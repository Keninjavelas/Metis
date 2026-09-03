# Metis CLI Reference

The Metis CLI provides an offline entrypoint for running architectural pipelines, performing infrastructure drift scans, and exporting `.metis` archives.

---

## Commands

### `build`
Runs the architecture & IaC synthesis pipeline locally.

```bash
python cli.py build --brief "<BRIEF_TEXT>" [--out <OUTPUT_JSON_PATH>]
```

**Options:**
- `--brief`: Architectural business brief or requirements text.
- `--out`: Target JSON file path (default: `metis_output.json`).

### `scan`
Scans local cloud environment for infrastructure drift.

```bash
python sentinel/main.py [--push]
```

### `export`
Exports project context into a portable `.metis` archive.

```bash
python scripts/export_project.py --project-id <ID> --out project.metis
```
