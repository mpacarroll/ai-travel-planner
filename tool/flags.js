// Feature flags for this page. Every new surface starts off in production
// (hq#1621 rules): it shows on a preview (this machine, or a Cloudflare Pages
// branch preview) and nowhere else until its flag here is set to true.
export const FLAGS = {
  // The card after "Build my trip request" that hands the finished request
  // to TripDeputy with the destination, dates and who's going filled in.
  handoffCard: false,
};

const PREVIEW_HOSTS = [/^localhost$/, /^127\.0\.0\.1$/, /^\[::1\]$/, /\.pages\.dev$/];

export function isOn(name, hostname = globalThis.location?.hostname || '') {
  if (FLAGS[name] === true) return true;
  if (!(name in FLAGS)) return false;
  return PREVIEW_HOSTS.some((re) => re.test(hostname));
}
