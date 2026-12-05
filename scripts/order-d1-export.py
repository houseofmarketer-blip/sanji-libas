#!/usr/bin/env python3
"""Prepare a trusted Wrangler D1 export for import into an empty database."""

import argparse
import collections
import os
import re
import sqlite3
from pathlib import Path


IDENTIFIER = r'(?:"([^"]+)"|([A-Za-z_]\w*))'


def table_name(statement, prefix):
    match = re.match(prefix + IDENTIFIER, statement, re.IGNORECASE)
    if not match:
        raise ValueError("Unrecognized table identifier in export")
    return match.group(1) or match.group(2)


def statements(source):
    with source.open(encoding="utf-8") as stream:
        pending = []
        for line in stream:
            pending.append(line)
            if line.rstrip().endswith(";") and sqlite3.complete_statement("".join(pending)):
                yield "".join(pending).strip()
                pending = []
    if "".join(pending).strip():
        raise ValueError("Incomplete statement at end of export")


def prepare(source, destination):
    tables = {}
    rows = collections.defaultdict(list)
    indexes, routines, sequence = [], [], []
    for sql in statements(source):
        kind = sql.upper()
        if kind.startswith("CREATE TABLE "):
            name = table_name(sql, r"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?")
            tables[name] = sql
        elif kind.startswith(("CREATE INDEX ", "CREATE UNIQUE INDEX ")):
            indexes.append(sql)
        elif kind.startswith(("CREATE TRIGGER ", "CREATE VIEW ")):
            routines.append(sql)
        elif kind.startswith("INSERT INTO "):
            name = table_name(sql, r"INSERT\s+INTO\s+")
            (sequence if name == "sqlite_sequence" else rows[name]).append(sql)
        elif re.fullmatch(r'DELETE FROM (?:"sqlite_sequence"|sqlite_sequence);', sql, re.IGNORECASE):
            sequence.append(sql)
        elif not re.fullmatch(r'PRAGMA\s+defer_foreign_keys\s*=\s*(?:ON|TRUE|1)\s*;', sql, re.IGNORECASE):
            raise ValueError("Unexpected statement in Wrangler export")
    if set(rows) - set(tables):
        raise ValueError("Export contains rows without table definitions")

    dependencies = {}
    with sqlite3.connect(":memory:") as schema:
        for statement in tables.values():
            schema.execute(statement)
        for name in tables:
            dependencies[name] = {
                row[0] for row in schema.execute('SELECT "table" FROM pragma_foreign_key_list(?)', (name,))
                if row[0] != name
            }

    ordered = []
    while dependencies:
        available = [name for name, refs in dependencies.items() if refs.issubset(ordered)]
        if not available:
            raise ValueError("Foreign key dependency cycle or missing table")
        for name in available:
            ordered.append(name)
            del dependencies[name]

    os.umask(0o077)
    with destination.open("x", encoding="utf-8") as output:
        for phase in (tables.values(), indexes, (sql for name in ordered for sql in rows[name]), sequence, routines):
            for sql in phase:
                output.write(sql + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("ordered", type=Path)
    args = parser.parse_args()
    prepare(args.export, args.ordered)


if __name__ == "__main__":
    main()
