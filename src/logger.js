// Minimal structured logger (DUET-10).
//
// Each log entry is one line of JSON, for example
//   {"time":"2026-12-12T04:00:00.000Z","level":"error","message":"Unexpected error",
//    "requestId":"3f2c...","method":"POST","path":"/api/assignments","error":"..."}
// One line per event is easy to search in the Render log viewer (search for a
// requestId to see everything about one request). No library is needed.
//
// Tests can silence it with logger.setOutput(() => {}).

let output = (line, level) => (level === 'error' ? console.error(line) : console.log(line));

function write(level, message, details = {}) {
  const entry = { time: new Date().toISOString(), level, message };
  for (const [key, value] of Object.entries(details)) {
    // Error objects do not turn into JSON on their own.
    entry[key] = value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : value;
  }
  output(JSON.stringify(entry), level);
}

module.exports = {
  info: (message, details) => write('info', message, details),
  warn: (message, details) => write('warn', message, details),
  error: (message, details) => write('error', message, details),
  setOutput(fn) { output = fn; },
};
