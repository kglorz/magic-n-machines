# Windows browser framework

The browser application uses the C++20 framework through Emscripten. The native operations use combat rules 13 and battlefield geometry 5. Browser saves retain their existing slot keys and data model.

## Build and run

Install Node.js with npm, Git, CMake 3.24 or newer, and MinGW-w64 with `mingw32-make.exe` on `PATH`. The Windows framework build was verified with Node 24, CMake 3.31.12, and Emscripten 4.0.16. In PowerShell, install and activate the SDK in a directory where you have write access.

```powershell
git clone https://github.com/emscripten-core/emsdk.git
Set-Location emsdk
.\emsdk.bat install 4.0.16
.\emsdk.bat activate 4.0.16
. .\emsdk_env.ps1
```

In the same PowerShell session, return to the Magic & Machines repository and run the commands below. Run development and preview servers in separate terminals when comparing them. The setup script uses `MinGW Makefiles` on Windows. Set `MNM_CMAKE` to an absolute CMake executable path or `MNM_CMAKE_GENERATOR` to an installed generator when using a different configuration. The repository also recognizes the local SDK under `build/framework-tools/emsdk`.

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run build
npm.cmd run preview
```

`npm.cmd run build:framework` builds both WebAssembly variants. Development, production build, and test commands invoke it through npm lifecycle scripts. The generated files go in `public/framework/single` and `public/framework/threads`, where Vite serves or copies them with the application. Serve `dist` over HTTP or HTTPS with the `.wasm` files using the `application/wasm` MIME type.

Vite development and preview send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Configure the same headers on the production HTML response to expose shared memory where the browser supports it. An unisolated context runs the single-threaded WebAssembly module. The module loader tries compatible WebAssembly execution after threaded initialization fails. If initialization still fails, the app displays the error.

## Interface and diagnostics

The module and worker both report ABI 1. The worker accepts a request ID and an ABI on every request and echoes them on results, progress, and errors. GA, PSO, Epoch review, and combat run in the native module. The browser worker returns typed results using the existing campaign field names. A batch of independent headless battles, including the H.I.M. post-battle analysis, uses two native lanes in an isolated worker. The GA and PSO retain their seeded evaluation order within each search.

| Operation | Worker request | WebAssembly export |
| --- | --- | --- |
| Initialize and inspect the runtime | `INIT` | `diagnostics()` after module initialization |
| Machine strategy and shared tactics | `RUN_GA`, `RUN_PSO`, `VALIDATE_EPOCH` | `runGA`, `runPSO`, `reviewEpoch` |
| Simulate one battle or a batch | `SIMULATE`, `BATCH` | `simulate`, `simulateBatch` |
| Step, read, or close a battle | `LIVE_OPEN`, `LIVE_STEP`, `LIVE_EVENTS`, `LIVE_RESULT`, `LIVE_CANCEL` | `LiveBattle` |
| Exchange intelligence | `IMPORT_INTELLIGENCE`, `EXPORT_INTELLIGENCE` | `importIntelligence`, `exportIntelligence` |
| Retrieve the shared profile | Direct module call | `tacticalProfile(memory)` |

The combat interface supports headless results, complete replay frames, and an incremental session with a tick budget per advance. Packed frames carry a unit roster followed by tick records, fixed-width unit records, and variable-length retaliation projectile records. Events are separate from frame state and retrievable with an event cursor. The worker transfers packed buffers to the client. TypeScript projects these records into visual effects, combat messages, and the existing playback state.

The intelligence interface accepts an ABI-tagged packet with tactical and Machine strategic state. Retrieval returns the shared tactical incumbent. GA and PSO emit progress after completed generations or iterations. Aborting a request terminates its dedicated worker, so cancellation also interrupts an in-progress native evaluation. Explicit live-session cancellation releases its combat state.

Open the game with `?frameworkDiagnostics=1` to view the module versions, thread mode, and native operation counters. Campaign diagnostics mark the GA, PSO, combat, and fitness backends as they execute. A worker compatibility reason appears when shared memory is unavailable or the threaded module fails to initialize.

## Verify the production path

The integration test launches headless Microsoft Edge with a fresh local profile. Set `MNM_BROWSER` to a Chromium-compatible executable to use a different browser. The test loads a normal campaign save, uses the game's Continue and Ready for Battle actions, and checks the runtime backend markers as battle playback starts. It also verifies a deterministic two-battle batch in each production worker mode and deliberately denies the WebAssembly file to check the visible error. Pass an optional development server URL to exercise that server in the same run.

```powershell
npm.cmd run build
npm.cmd run test:browser-framework
npm.cmd run test:browser-framework -- http://localhost:3000
npm.cmd run benchmark:combat
npm.cmd run benchmark:combat -- --wasm
npm.cmd test
```

The combat benchmarks use the same 16 seeds and formations. Full result hashes include playback logs and effects, so compare outcomes, duration, and survivors separately when checking mechanical parity.
