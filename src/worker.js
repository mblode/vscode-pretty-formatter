// The bundled worker (scripts/build.mjs). src/formatter/worker.js is the core copy, Twig only, used by tests.
const { parentPort, workerData } = require("node:worker_threads");
require("./multiformat")
  .formatEdits(workerData.source, workerData.options, workerData.range)
  .then(
    (edits) => parentPort.postMessage({ edits }),
    (error) => parentPort.postMessage({ error: error.message }),
  );
