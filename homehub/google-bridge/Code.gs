/**
 * Home Hub → Google Calendar bridge.
 *
 * Paste this whole file into a new project at https://script.google.com, set SECRET below,
 * then Deploy → New deployment → type "Web app" → Execute as: Me → Who has access: Anyone.
 * Copy the web app URL ending in /exec into Home Hub → Settings → Connections, with the secret.
 *
 * The hub calls GET <url>?key=<secret>&days=14 every 15 minutes and shows the events read-only.
 * Nothing here writes to your calendar. Only someone who knows the URL and the secret can read it,
 * so treat the pair like a password and redeploy with a new SECRET if it ever leaks.
 */

var SECRET = 'change-me-to-a-long-random-phrase';

// Leave empty to include every calendar you can see (own, shared, subscribed).
// Or list calendar IDs / names to include, e.g. ['primary', 'Family', 'school@group.calendar.google.com'].
var CALENDARS = [];

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!SECRET || p.key !== SECRET) return json_({ error: 'bad key' }, 403);
  var days = Math.min(60, Math.max(1, Number(p.days) || 14));
  var now = new Date();
  var from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  var to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  var cals = CalendarApp.getAllCalendars().filter(function (c) {
    if (!CALENDARS.length) return true;
    return CALENDARS.indexOf(c.getId()) >= 0 || CALENDARS.indexOf(c.getName()) >= 0 || (CALENDARS.indexOf('primary') >= 0 && c.isMyPrimaryCalendar());
  });
  var out = [];
  cals.forEach(function (cal) {
    var color = cal.getColor();
    cal.getEvents(from, to).forEach(function (ev) {
      if (ev.getMyStatus && ev.getMyStatus() === CalendarApp.GuestStatus.NO) return;
      out.push({
        id: ev.getId(),
        title: ev.getTitle() || '(no title)',
        start: ev.getStartTime().toISOString(),
        end: ev.getEndTime().toISOString(),
        allDay: ev.isAllDayEvent(),
        calendar: cal.getName(),
        color: color,
        location: ev.getLocation() || '',
      });
    });
  });
  out.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
  return json_({ ok: true, generated: now.toISOString(), timezone: Session.getScriptTimeZone(), calendars: cals.map(function (c) { return c.getName(); }), events: out });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
