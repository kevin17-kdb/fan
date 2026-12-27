# Nexus · Distributed rendering studio

Can a group finish a render if one laptop leaves halfway through? Nexus splits one ray-traced image across browser workers, detects abandoned tiles and shows how the remaining workers recovered.

![Orbit compute floor and rendered sample](docs/studio.jpg)

## Run it

Use Python 3.10 or newer and a modern browser. The application has no external runtime packages or build step.

```sh
git clone https://github.com/kevin17-kdb/fan.git
cd fan
python server.py
```

On Windows you can use `py server.py`. On Linux and macOS use `python3 server.py` if necessary. Open [127.0.0.1:8080](http://127.0.0.1:8080). Stop any previous server using that port or set PORT before starting.

## Live demo

1. **Orbit** shows the logical worker topology. Each node is a Web Worker. Four start in the host tab by default. Drag to rotate, use the zoom buttons and choose Configure to change this tab’s contribution.
2. Choose **New render**. Try Glacier, expand the sphere editor and adjust a sphere’s height or position. Use Fine or Ultra quality for enough time to run the experiment. The initial Eclipse image is a preset preview. The running canvas fills with actual pixels returned by workers.
3. Click a busy worker and choose **Disconnect worker**. This revokes its lease at the coordinator. The browser may finish its current computation but that result will be ignored. Reconnect it by clicking the same node. With no enabled workers the job waits.
4. **Chronos** replays the recorded sequence. Find the interruption, step forward and locate the reassigned tile in the downloadable JSON trace. Playback advances by event, not by original wall time.
5. **Synapse** shows delivery times including transfer, median and p95 latency, requeues and per-worker totals. Repeat the same settings with one and four workers. Compare elapsed times in **Nexus**, the job history. Download the PNG before shutting down.

## Add another participant

Open another tab on the host for a quick test. Each tab starts its own worker pool. For a second computer use a trusted private network. Start the host with the LAN binding before the run.

```powershell
$env:HOST="0.0.0.0"
py server.py
```

On Linux or macOS use `HOST=0.0.0.0 python3 server.py`. On the host open the loopback URL above, choose Connect device and replace HOST-IP in the invitation with the host's private address. Open the entire link on a trusted peer. Keep each tab open. Background throttling can delay work.

The invitation is a shared bearer capability with full studio control. Any trusted participant can stop renders, supply pixels and use enabled AI features. Transport is plain HTTP. Do not expose it publicly. Restarting rotates the invitation and clears history. The server trusts pixel contents and validates byte length and lease ownership. Use only consenting participants and their own machines.

## Free local AI

Install [Ollama](https://ollama.com/download) on the host. On Windows with Python installed, double-click **Start-Nexus.cmd** and approve the first model download when prompted. The launcher starts the local provider if necessary and opens Careers. Without a model, job search and fixed interviews still work.

For a manual start, run these commands in the repository with Ollama running.

```sh
ollama pull qwen2.5:3b
python server.py
```

Open **AI settings** to check detection. Reload Nexus after installing the model. The first inference can take longer. Change OLLAMA_MODEL to select another installed local chat model that supports JSON output. Nexus calls Ollama at 127.0.0.1:11434 on the host. No paid service is used in the default mode. Internet access is needed for the initial model download and employer feeds. Local inference uses the host's memory, CPU or GPU.

### Local API key for scripts

A new random Nexus key is generated on each server start. On the host, select **AI settings → Copy Nexus API key**. It expires on restart. Keep the key private and out of Git. The web UI authenticates automatically. The key authorizes local scripts to use /api/fit, /api/interview, /api/job-search and /api/ask on loopback. It cannot access external AI providers directly or control render jobs.

Example in PowerShell after copying the key

```powershell
$headers = @{Authorization = "Bearer $((Get-Clipboard).Trim())"}
$body = @{profile="Python and C++ projects"; posting="Backend internship requiring Python"} | ConvertTo-Json
Invoke-RestMethod -Uri http://127.0.0.1:8080/api/fit -Method Post -Headers $headers -ContentType application/json -Body $body
```

### Hosted option

To opt in explicitly, set NEXUS_AI to openai and configure OPENAI_API_KEY on the server before launching with python server.py. OPENAI_MODEL defaults to gpt-4.1-mini. Hosted requests may incur fees. The Windows launcher selects local mode. If the selected provider fails, Nexus does not switch providers. Render analysis sends run metadata and timings to the selected provider, excluding pixels and sphere geometry.

## Architecture

- A Python HTTP coordinator holds the last six jobs in memory and serializes scheduling decisions under a lock. It serves a single studio with one concurrent job and up to 16 workers. The application never accepts executable jobs.
- Each scene becomes 160 tiles ordered from the center outward. Each worker pulls one tile and returns its RGB buffer along with a unique assignment ticket. Only a current ticket for that worker can commit the result. Work can repeat but each tile is accepted at most once per job.
- The coordinator reclaims tiles on administrative disconnect, seven seconds without worker contact or a 12-second lease expiry. Checks run on requests. An overly slow worker may time out repeatedly. Use fewer samples or a smaller image in that case.
- The JavaScript ray tracer supports three color palettes and up to eight spheres. Pixel-local sample seeds let independent workers reproduce the same rays without shared random state. Browser engines and hardware may differ in floating-point rounding.
- The client fetches incremental event and tile batches. Chronos reconstructs the image from accepted tiles. Trace exports contain timings and scene settings, not raw pixel data.
- The floor is a rotatable canvas projection of worker topology. It does not claim to locate physical devices or measure GPU utilization.

## Verification

```sh
python -m unittest discover -s tests
```

Optional end-to-end tests require Python Playwright and Chromium. Install with `python -m pip install playwright` and `python -m playwright install chromium`. Run each script against a freshly started server with no other tabs connected. Restart the server between scripts. CHROME can point to a local Chromium binary.

```sh
python tests/browser.py
python tests/peers.py
```

The browser suite compares a recovered PNG against an uninterrupted render, checks the worker that delivered the revoked tile, tests the editor, and exercises four mobile layouts. The peer test uses two isolated browser contexts on the same machine. These checks do not establish speedups on a physical LAN. Run history, timings and splits vary by machine.

The earlier [Branchroom project](https://github.com/kevin17-kdb/fan/tree/branchroom) remains on its own branch.

## Career studio

Open [Careers](http://127.0.0.1:8080/interview) after starting the server. Opening this URL directly does not start any render workers. The Careers tab also works during a render.

- **Job radar** uses the [Greenhouse public job board API](https://docs.greenhouse.io/job-board.html) for IMC, Jane Street, DRW, Jump Trading, Tower Research, Stripe, GitLab, Cloudflare, MongoDB, Databricks, Rubrik and Discord. It covers these boards only. It displays failed sources and caches successful checks for up to ten minutes. The server requires internet access.
- **Search** accepts comma-separated alternatives in the title and location fields. Clear the India filter for worldwide results. Interns & graduates checks title keywords only. Eligibility and availability should be confirmed on the employer's site. Related openings use title overlap and location. Opening an application link does not submit anything.
- **Alerts** records existing matches as the baseline for each available board. Save up to ten searches. New postings enter a 100-item inbox. Select Enable desktop alerts under Alerts to request browser permission. Checks run roughly every ten minutes while a Nexus tab is open. Sleeping devices, closed tabs and browser throttling can delay or prevent notifications. Desktop notifications require a supported browser and secure context such as localhost. No email, scheduled server checks or closed-browser push service.
- **AI fit analysis** compares the profile you enter with the selected job. It suggests missing evidence, an interview question, a practice exercise and a resume bullet. Check all suggestions before using them. The explicit analysis button sends your profile and an excerpt of the posting to the selected AI provider through the host.
- **Interview Studio** supports HFT, backend and software engineering tracks. Practice this job copies the role into an editable brief. Choose three or five rounds. AI mode sends the brief and conversation to the selected provider on each turn. The local alternative uses fixed questions and self-review prompts without a provider. Download the report before closing the tab.
- Saved searches, inbox items and bookmarks use local browser storage. The application keeps the profile and transcript in tab memory. Avoid sensitive data, especially on shared hosts. AI features use the same provider as performance analysis.

Run `python tests/careers_browser.py` with the local server running and Playwright installed. This test uses simulated listings, provider responses and desktop notifications. The standard unittest suite also covers employer source validation and the interview response parser.

### Search descriptions and open applications

In **Careers → Job radar**, choose a location and optionally a company and career stage. Use **Search postings** for a query such as “C++ low latency trading”. Clear the location for worldwide results. The separate title field controls newest-first browsing and saved alerts. A description search is a one-time query.

- Click a job card, its title or **Apply ↗** to open the exact HTTPS application URL provided by the employer board in a new tab. **Prepare** stays in Nexus. Nothing is submitted on your behalf. A posting can close between feed refreshes.
- Search uses an in-memory SQLite FTS5 index with BM25 ranking over titles, employers, locations and full descriptions. A simpler keyword ranking is used if FTS5 is unavailable. Up to twelve results include contiguous excerpts. No API key is needed for this step.
- **Compare with Ollama** (or OpenAI in hosted mode) sends the question and up to five retrieved excerpts and their role metadata to the configured provider. Hosted mode may incur API fees. The server accepts only citations whose listing IDs and quoted text match those excerpts. All links are assembled from the employer feed. Interpretations still require human review. Unavailable AI or rejected citations leave the original listings accessible.
