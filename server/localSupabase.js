// A read-only stand-in for the Supabase client that answers queries from a
// local snapshot (GET /api/sync). It implements exactly the subset of the
// query builder that server/api.js uses, with PostgREST semantics, so the
// browser can run the real API code offline and get the same answers.
//
// Supported: from(t).select(cols).eq().ilike().in().order().limit().range()
//            .maybeSingle().single(), awaited as { data, error }.
// Writes (insert/delete/rpc) return an error: they need the real server.

const OFFLINE_WRITE_ERROR = {
  code: "OFFLINE",
  message: "You're offline. Adding or deleting records needs an internet connection.",
};

function asText(value) {
  return value == null ? null : String(value);
}

function likeToRegExp(pattern) {
  let source = "";
  for (const ch of String(pattern)) {
    if (ch === "%") source += "[\\s\\S]*";
    else if (ch === "_") source += "[\\s\\S]";
    else source += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`, "i");
}

function isNumeric(value) {
  return typeof value === "number" && Number.isFinite(value);
}

// Text ordering: the database's collation (en_US-like) — compare with the
// default ICU collation so e.g. ids sort the same way as on the server.
const collator = new Intl.Collator("en", { sensitivity: "variant", numeric: false });

function compareValues(a, b) {
  if (isNumeric(a) && isNumeric(b)) return a - b;
  return collator.compare(String(a), String(b));
}

function project(row, columns) {
  if (!columns || columns === "*") return { ...row };
  const out = {};
  for (const col of columns.split(",").map((c) => c.trim()).filter(Boolean)) {
    if (col === "*") return { ...row };
    out[col] = row[col];
  }
  return out;
}

class LocalQuery {
  constructor(rows, tableExists, table) {
    this.rows = rows;
    this.tableExists = tableExists;
    this.table = table;
    this.filters = [];
    this.orders = [];
    this.columns = "*";
    this.limitCount = null;
    this.rangeFrom = null;
    this.rangeTo = null;
    this.singleMode = null; // "maybe" | "one"
    this.writeError = null;
  }

  select(columns = "*") {
    this.columns = columns;
    return this;
  }

  eq(column, value) {
    const want = asText(value);
    this.filters.push((row) => row[column] != null && asText(row[column]) === want);
    return this;
  }

  ilike(column, pattern) {
    const re = likeToRegExp(pattern);
    this.filters.push((row) => row[column] != null && re.test(String(row[column])));
    return this;
  }

  in(column, values) {
    const wanted = new Set((values || []).map(asText));
    this.filters.push((row) => row[column] != null && wanted.has(asText(row[column])));
    return this;
  }

  order(column, { ascending = true, nullsFirst } = {}) {
    // PostgreSQL default: NULLS LAST for ASC, NULLS FIRST for DESC.
    this.orders.push({ column, ascending, nullsFirst: nullsFirst ?? !ascending });
    return this;
  }

  limit(count) {
    this.limitCount = count;
    return this;
  }

  range(from, to) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybe";
    return this;
  }

  single() {
    this.singleMode = "one";
    return this;
  }

  insert() {
    this.writeError = OFFLINE_WRITE_ERROR;
    return this;
  }

  delete() {
    this.writeError = OFFLINE_WRITE_ERROR;
    return this;
  }

  run() {
    if (this.writeError) return { data: null, error: this.writeError };
    if (!this.tableExists) {
      return {
        data: null,
        error: { code: "PGRST205", message: `Table ${this.table} is not in the offline data` },
      };
    }
    let rows = this.rows.filter((row) => this.filters.every((test) => test(row)));
    if (this.orders.length) {
      rows = rows
        .map((row, index) => ({ row, index }))
        .sort((x, y) => {
          for (const { column, ascending, nullsFirst } of this.orders) {
            const a = x.row[column];
            const b = y.row[column];
            if (a == null || b == null) {
              if (a == null && b == null) continue;
              return (a == null) === nullsFirst ? -1 : 1;
            }
            const cmp = compareValues(a, b);
            if (cmp !== 0) return ascending ? cmp : -cmp;
          }
          return x.index - y.index;
        })
        .map(({ row }) => row);
    }
    if (this.rangeFrom != null) rows = rows.slice(this.rangeFrom, this.rangeTo + 1);
    if (this.limitCount != null) rows = rows.slice(0, this.limitCount);
    const data = rows.map((row) => project(row, this.columns));

    if (this.singleMode === "maybe") {
      if (data.length > 1) {
        return {
          data: null,
          error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" },
        };
      }
      return { data: data[0] ?? null, error: null };
    }
    if (this.singleMode === "one") {
      if (data.length !== 1) {
        return {
          data: null,
          error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" },
        };
      }
      return { data: data[0], error: null };
    }
    return { data, error: null };
  }

  then(resolve, reject) {
    try {
      return Promise.resolve(this.run()).then(resolve, reject);
    } catch (err) {
      return Promise.reject(err).then(resolve, reject);
    }
  }
}

/**
 * @param {() => Record<string, object[]> | null} getTables  current snapshot tables
 */
export function createLocalSupabase(getTables) {
  return {
    from(table) {
      const tables = getTables() || {};
      const exists = Object.prototype.hasOwnProperty.call(tables, table);
      return new LocalQuery(exists ? tables[table] : [], exists, table);
    },
    rpc() {
      return Promise.resolve({ data: null, error: OFFLINE_WRITE_ERROR });
    },
  };
}
