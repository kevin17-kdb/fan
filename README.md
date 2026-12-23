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

## Optional AI

Set OPENAI_API_KEY in the server environment before launching. OPENAI_MODEL defaults to gpt-4.1-mini. Ask AI shows local timing summaries without credentials. Those summaries are deterministic. With a key, the explicit Send to OpenAI action sends the question, job metadata, worker identifiers, interruption counts and tile timings to the Responses API. It excludes pixels and sphere geometry. Requests may incur charges. Never commit credentials.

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
