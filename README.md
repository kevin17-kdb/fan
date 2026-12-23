# Branchroom

Recover offline spreadsheet work, reconcile competing edits and turn a lost update into a repeatable test.

![Overview with a live budget preview, contested values and the local assistant](docs/branchroom.png)

## Who would use it?

A festival coordinator shares a budget with production and catering. The venue has patchy connectivity. One editor changes the number of LED panels while another gets a revised quote and edits the same cell. Forwarding a new CSV would make the last sender the accidental winner. Branchroom shows both answers and what each would cost before anyone publishes.

A pilot could start with one event team and measure time spent reconciling copies, silent overwrites observed and drafts recovered. This repository contains a working prototype with sample data. Adoption and willingness to pay remain open questions.

## Start locally

Use Linux or WSL with Python 3.11+, SQLite 3.38+, GNU Make and a C++20 compiler.

```sh
git clone https://github.com/kevin17-kdb/fan.git
cd fan
make run
```

Open **http://127.0.0.1:8080**. A fresh browser profile gets a sample with three conflicts. Workbooks opens CSV import, blank sheets, local drafts and new samples. Set a display name from the top-right avatar.

Optional container build

```sh
docker build -t branchroom .
docker run --rm -p 127.0.0.1:8080:8080 -v branchroom-data:/data branchroom
```

For optional AI explanations, set OPENAI_API_KEY in the server environment before startup. OPENAI_MODEL defaults to gpt-4.1-mini. Restart after changes. The server sends the three selected cell values, address and up to eight formula impacts to the OpenAI Responses API only after confirmation. The app requests store=false. Do not submit sensitive values. AI cannot publish or resolve edits. The test suite mocks the provider.

## Compare real files

Choose **Overview → Compare CSV files**. Supply a shared original, your copy and a teammate’s copy. Keep headers identical and keep unique, nonblank IDs in column A in the same order. All three files go to the Branchroom server. The incoming copy becomes revision 2, and your edits remain a draft. Each file must be at most 4 MB. Formula analysis needs formulas in the CSV. Spreadsheets exported as plain computed numbers lose their dependencies.

## Local assistant and optional generative AI

**Ask AI** opens the overview from any workbook tab. The browser runs a small English naive Bayes intent classifier trained on bundled example questions. It recognizes summaries, budget planning, single-edit impact, recovery and publishing. It has no general conversational ability. A deterministic solver enumerates the two choices for each open cell, keeping resolved choices fixed. Select the right numeric formula before optimizing. Budget limits are inclusive. Among feasible plans it minimizes changes from incoming, then total value. With no cap it minimizes the total. Check operational requirements yourself. The solver handles up to 10 open conflicts and two million cell-combination pairs. The selector exposes the last 500 formulas.

Generative review is separate. When the key is configured, **Ask OpenAI** sends your question, the selected formula address and preview result, and up to eight conflicts with labels and selections after confirmation. The per-cell review in Merge review sends the narrower payload described above.

## Two-minute walkthrough

1. On the fresh sample, try **Stay under ₹2,40,000**. The suggested preview is ₹2,36,350. Open Merge review and inspect C4. Changing the count from 16 to 14 reduces the total by 6,400 with other decisions held constant. Unresolved cells preview the incoming edit.
2. Open Race replay. Step through two readers followed by two writers. Contrast silent overwrite with the conflict check. Download the captured Python test into the repository root and run it with Python after make. It embeds the three values.
3. Resolve all three cells. Publish and fork an earlier revision under Workbook to inspect a separate copy.
4. Import a CSV and share the link with a second browser profile on the same machine. Edit the same cell in both. Publish in one profile and refresh in the other. Independent edits merge automatically.
5. After the service worker is ready, disconnect and edit in Workbook. Reload offline and reconnect. Try the one-use draft link in a second profile. Cross-device use requires the same reachable secure origin. A localhost URL only works on the machine hosting it.

## Design and invariants

- **Recovery** — IndexedDB holds a local snapshot per workbook. A read/write transaction preserves the displaced draft as a backup when a stale tab writes. Browser storage can be cleared or evicted. Offline recovery covers this editor only. Handoff tokens are single use for 15 minutes. Expired records are pruned on the next handoff.
- **Merge** — Python maps exact string values to dense integer IDs. C++ classifies three contiguous arrays in one pass. The browser previews the decisions. The server recomputes from stored base and head revisions. A changed head invalidates resolutions. Even equivalent numeric spellings can conflict because raw text matters.
- **Persistence** — SQLite WAL stores immutable full snapshots. BEGIN IMMEDIATE serializes publication before checking the current head. A stale request fails and must be reviewed. Writes across different books also serialize. A future multi-node version could partition by workbook, use transactional compare-and-swap and store periodic snapshots plus deltas.
- **Replay** — The engine extracts one conflicting cell and enumerates all six interleavings preserving each editor's read-before-write order. It calls the real merge function for every guarded write. Four overlapping schedules flag a conflict and two serial controls pass. This is a model of a lost update. It neither records production timings nor simulates the entire database.
- **Calculation** — A bounded parser handles numeric arithmetic, parentheses, A1 references and SUM ranges. The impact panel recalculates both alternatives against the same remaining choices. It uses JavaScript numbers. Error values and unsupported functions need manual review.

## Test and measure

```sh
make test
node tests/calc.mjs
make bench
# Optional end-to-end suite, Node 20+ and Python Playwright
python3 -m pip install playwright
python3 -m playwright install chromium
sh tests/run.sh
```

Stop the local server before the browser suite. The script starts a disposable database on port 8080. Set CHROME to use a local Chromium binary. Tests cover all 27 assignments of three representative values, 12 simultaneous publishers, replay, one-time handoff, expiry, formula errors, offline reload, CSV import, two-tab backup and a downloaded regression test.

### One development run

Linux x86-64, GCC 14.2 -O3, Python 3.12.16. Warm-up followed by repeated calls on the same input. No network, rendering or disk writes. Rerun bench.py on your own hardware.

| Measurement | Cells | Runs | Median | p95 |
| --- | ---: | ---: | ---: | ---: |
| C++ classifier on prepacked IDs | 1,000,000 | 100 | 0.611 ms | 1.069 ms |
| Python validation, interning, native pass and result assembly | 130,000 | 20 | 245.564 ms | 307.115 ms |

The second workload reflects the current sheet limit. The first isolates native throughput. Python object conversion and validation deserve profiling before optimizing the native loop. Neither measurement represents end-to-end user latency.

## API

POST JSON to /api/ followed by the operation name. Examples use the Python standard library.

```python
import json, urllib.request
def call(op, data):
    req = urllib.request.Request('http://127.0.0.1:8080/api/'+op,
        json.dumps(data).encode(), {'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(req))
draft = call('demo', {})
review = call('review', draft)
print(review['conflicts'])
draft.update(author='Alex', choices={'C4':'14','D7':'180','C9':'925'})
print(call('publish', draft)['base'])
```

| Operation | Input |
| --- | --- |
| compare | original, mine, theirs as CSV strings, optional name |
| create / csv | name, author, rectangular rows of strings / csv text in csv |
| open / version | id / id and revision v |
| review / publish | id, base revision, target head, rows, choices keyed by address, plus author for publish |
| handoff / claim | draft / token |
| replay | distinct strings base, local, head |
| explain | selected cell values and impact summary |

## Boundaries

Single-server demo for trusted users. Anyone with a workbook link can edit. Display names are unverified. Keep the default loopback binding. Add authentication, access controls, quotas, HTTPS, audit retention and protected backups before public hosting. Local snapshots and the SQLite database are unencrypted. Browser storage holds past workbooks and backups on that profile.

Fixed rectangular sheets up to 5,000 rows by 26 columns, 500 characters per cell and one million characters total. Single-file CSV import creates a new workbook. Three-file comparison creates a new version history. Coordinates identify cells, so both editors must keep row order. No XLSX, formatting round-trip, structural edits or arbitrary browser form recovery. CSV export prefixes formula-like text with an apostrophe to reduce accidental execution. Use version forks for editable formulas. Online operations include publish, refresh, handoff, AI, replay and new workbook creation.
