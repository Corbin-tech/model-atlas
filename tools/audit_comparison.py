"""Recompute Atlas CSV efficiency labels independently with SQLite."""

import argparse
import csv
import math
import sqlite3
from pathlib import Path


def audit(path: Path) -> None:
    db = sqlite3.connect(":memory:")
    db.execute("""
        CREATE TABLE models (
            name TEXT NOT NULL, cost REAL NOT NULL CHECK(cost >= 0),
            score REAL NOT NULL CHECK(score BETWEEN 0 AND 100),
            efficient TEXT NOT NULL CHECK(efficient IN ('yes', 'no'))
        )
    """)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream, strict=True):
            cost = float(row["USD per task"])
            score = float(row["Intelligence"])
            if not math.isfinite(cost) or not math.isfinite(score):
                raise ValueError("Expected finite cost and score")
            db.execute("INSERT INTO models VALUES (?, ?, ?, ?)",
                       (row["Model"], cost, score, row["Efficient"]))

    # Pairwise dominance is independent of the sorted scan in the web app.
    results = db.execute("""
        SELECT name, efficient, NOT EXISTS (
            SELECT 1 FROM models AS other
            WHERE other.cost <= m.cost AND other.score >= m.score
              AND (other.cost < m.cost OR other.score > m.score)
        ) AS expected
        FROM models AS m
    """).fetchall()
    db.close()
    if not results:
        raise ValueError("Expected at least one comparison row")
    mismatches = [name for name, flag, expected in results
                  if (flag == "yes") != bool(expected)]
    if mismatches:
        raise ValueError(f"Efficiency mismatch for {mismatches!r}")
    count = sum(expected for _, _, expected in results)
    print(f"Illustrative comparison verified. {count} of {len(results)} efficient.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path", type=Path)
    args = parser.parse_args()
    try:
        audit(args.csv_path)
    except (OSError, KeyError, TypeError, ValueError, csv.Error, sqlite3.Error) as error:
        parser.error(str(error))
