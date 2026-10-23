# Metis CLI Reference

The Metis CLI provides an offline entrypoint for running architectural pipelines, performing infrastructure drift scans, and exporting `.metis` archives.

---

## Commands

### `build`
Runs the architecture & IaC synthesis pipeline locally.

```bash
python cli.py build --brief "<BRIEF_TEXT>" [--out <OUTPUT_JSON_PATH>]
```

The build uses an isolated temporary SQLite database and the deterministic
provider, so it works offline without API keys. All eleven workflow stages run
(requirements through delivery), and each stage's structured output is written
to the target JSON file under `outputs`.

**Options:**
- `--brief`: Architectural business brief or requirements text.
- `--out`: Target JSON file path (default: `metis_output.json`).

### `scan`
Scans a local cloud environment for infrastructure drift and, with `--push`,
relays only the anonymized diff to the API's `/api/v1/sentinel/diff` endpoint.

```bash
METIS_API_TOKEN=<jwt> METIS_PROJECT_ID=<project> python sentinel/main.py [--push]
```

### `export`
Exports project context into a portable `.metis` archive containing
`metis.json`, the brief, generated artifacts, and ADRs.

```bash
python scripts/export_project.py --project-id <ID> --out project.metis
```
