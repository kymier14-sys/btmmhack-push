// Static host for the MM Cycle Guide page. Serves the built index.html only.
// Research UI only. Not financial advice.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
