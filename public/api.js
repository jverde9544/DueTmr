// Shared helper for calling the DueTmr API from every private page (DUET-10).
// It used to be copied into each page script; one copy means one place to fix.
//
// It never throws. It always returns { ok, status, data }, where data.error
// holds a message that is safe to show, even when:
//   - the network is down or the free server is still waking up
//   - the server answers with something that is not JSON
// If the session has ended it sends the visitor to the login page.
// eslint-disable-next-line no-unused-vars
async function api(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, data: { error: 'Could not reach DueTmr. Check your connection and try again.' } };
  }

  if (response.status === 401) {
    window.location.href = '/';
    return { ok: false, status: 401, data: {} };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok && !data.error) {
    data.error = response.status >= 500
      ? 'DueTmr hit a problem. Please try again in a minute.'
      : 'That did not work. Please check and try again.';
  }
  return { ok: response.ok, status: response.status, data };
}
