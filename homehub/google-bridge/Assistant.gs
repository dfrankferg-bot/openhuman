/**
 * Home Hub → AI assistant bridge (Claude).
 *
 * The tablet turns speech into text on its own (see VOICE.md), then sends the words here with a compact copy of
 * the planner. This script asks Claude what to say and which small actions to take, and returns both as JSON.
 * The hub checks every action against its own lists before applying it, and shows an Undo.
 *
 * Set-up, once, on a computer:
 *   1. https://script.google.com → New project → paste this whole file.
 *   2. Set SECRET to a long phrase of your own, and ANTHROPIC_API_KEY to a key from https://console.anthropic.com.
 *      Keys live only in this script, in your Google account; the tablet never sees them.
 *   3. Deploy → New deployment → type "Web app" → Execute as: Me → Who has access: Anyone. Copy the /exec URL.
 *   4. Home Hub → Settings → Assistant → Connect: paste the URL and the secret.
 * After editing this file, Deploy → Manage deployments → edit → New version, or the tablet keeps the old code.
 *
 * Anyone with the URL and the secret can spend your API credit and read what the hub sends, so keep both private
 * and redeploy with a new SECRET if they leak. Nothing here is stored: each request is answered and forgotten.
 */

var SECRET = 'change-me-to-a-long-random-phrase';
var ANTHROPIC_API_KEY = 'paste-your-anthropic-api-key-here';
var MODEL = 'claude-sonnet-5-6';       // claude-haiku-5-5 is faster and cheaper; claude-opus-5-6 is sharper.
var MAX_TOKENS = 1024;

var SYSTEM = [
  'You are the voice of a family\'s wall-mounted Home Hub planner. You will be given the planner as JSON (today\'s date, plan,',
  'calendar, habits, routines, grocery list, meals, notes, goals, projects, chores, bills, budgets, people, challenges, workouts,',
  'bucket list) and one thing the person said out loud. Reply ONLY by calling the "hub" tool.',
  '',
  'Rules:',
  '- "say" is spoken aloud by the tablet: one or two short, warm, plain sentences. No markdown, no lists, no ids.',
  '- For a question ("what is on tomorrow?", "how much is left in the food budget?") answer in "say" and return no actions.',
  '- For a request to add or change something, return the smallest set of actions that does it, and say what you did.',
  '- Only use ids that appear in the planner JSON. Never invent an id. If nothing matches, say so and do nothing.',
  '- Dates are YYYY-MM-DD; times are 24-hour HH:MM. "Tomorrow", "Friday", "tonight" are relative to the planner\'s today.',
  '  A weekday that is today means next week. An hour from 1 to 7 with no am/pm means afternoon or evening.',
  '- Removing or unticking things needs the person to have asked for exactly that. When unsure, add to the inbox and say so.',
  '- Speech recognition can mishear a word. Prefer the reading that fits the planner (a habit or person that exists).',
  '- Keep the household\'s own wording for titles. Capitalise the first letter of grocery items.',
].join('\n');

var OPS = ['inbox.add', 'inbox.remove', 'plan.add', 'plan.update', 'plan.done', 'plan.remove', 'grocery.add', 'grocery.got', 'grocery.remove',
  'note.add', 'note.remove', 'habit.tick', 'chore.done', 'bill.paid', 'spending.add', 'goal.step', 'goal.progress', 'routine.step',
  'meal.set', 'project.task', 'project.task.done', 'person.contact', 'workout.done', 'challenge.tick'];

var HUB_TOOL = {
  name: 'hub',
  description: 'Speak to the person and change the planner.',
  input_schema: {
    type: 'object',
    properties: {
      say: { type: 'string', description: 'What the tablet says aloud: one or two short sentences.' },
      actions: {
        type: 'array',
        description: 'Changes to make, in order. Empty for a question or when nothing should change.',
        items: {
          type: 'object',
          properties: {
            op: { type: 'string', enum: OPS },
            id: { type: 'string', description: 'The id of the thing to change (plan item, grocery item, habit, chore, bill, note, person, workout, challenge, goal for goal.progress).' },
            title: { type: 'string', description: 'plan.add / plan.update / note.add / meal.set title.' },
            text: { type: 'string', description: 'inbox.add text, or project.task text.' },
            body: { type: 'string', description: 'note.add body.' },
            date: { type: 'string', description: 'YYYY-MM-DD for plan.add, plan.update, habit.tick, chore.done, spending.add, meal.set, routine.step, person.contact, challenge.tick. Defaults to today.' },
            time: { type: 'string', description: 'HH:MM (24h) or "" for plan.add / plan.update.' },
            kind: { type: 'string', enum: ['task', 'event', 'fun', 'bill'], description: 'plan.add / plan.update kind.' },
            repeat: { type: 'string', enum: ['none', 'weekly'] },
            items: { type: 'array', items: { type: 'string' }, description: 'grocery.add item names.' },
            qty: { type: 'string', description: 'grocery.add quantity for a single item, e.g. "2" or "500 g".' },
            done: { type: 'boolean', description: 'plan.done, goal.step, routine.step, project.task.done, workout.done. Default true.' },
            on: { type: 'boolean', description: 'habit.tick / challenge.tick: false to untick. Default true.' },
            got: { type: 'boolean', description: 'grocery.got. Default true.' },
            paid: { type: 'boolean', description: 'bill.paid. Default true.' },
            amount: { type: 'number', description: 'spending.add amount.' },
            what: { type: 'string', description: 'spending.add description.' },
            category: { type: 'string', description: 'spending.add budget category id or name.' },
            current: { type: 'number', description: 'goal.progress new value for a number goal.' },
            goalId: { type: 'string' }, stepId: { type: 'string' }, routineId: { type: 'string' }, projectId: { type: 'string' }, taskId: { type: 'string' },
            slot: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'], description: 'meal.set slot.' },
            color: { type: 'string', enum: ['yellow', 'blue', 'rose', 'green', 'sand'], description: 'note.add colour.' },
          },
          required: ['op'],
        },
      },
    },
    required: ['say', 'actions'],
  },
};

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: 'bad request' }); }
  if (!SECRET || body.key !== SECRET) return json_({ ok: false, error: 'bad key' });
  if (!ANTHROPIC_API_KEY || ANTHROPIC_API_KEY.indexOf('paste-') === 0) return json_({ ok: false, error: 'Set ANTHROPIC_API_KEY in the bridge script' });
  var text = String(body.text || '').slice(0, 2000).trim();
  if (!text) return json_({ ok: false, error: 'nothing said' });
  var context = body.context && typeof body.context === 'object' ? body.context : {};

  var payload = {
    model: MODEL, max_tokens: MAX_TOKENS, system: SYSTEM,
    tools: [HUB_TOOL], tool_choice: { type: 'tool', name: 'hub' },
    messages: [{ role: 'user', content: 'Planner (JSON):\n' + JSON.stringify(context) + '\n\nThe person said: "' + text.replace(/"/g, '\'') + '"' }],
  };
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(payload),
  });
  var code = res.getResponseCode();
  var data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (err) { data = {}; }
  if (code >= 300) return json_({ ok: false, error: (data.error && data.error.message) || ('Claude answered ' + code) });

  var content = data.content || [];
  var tool = null;
  for (var i = 0; i < content.length; i++) if (content[i].type === 'tool_use') { tool = content[i]; break; }
  if (!tool || !tool.input) {
    var said = content.map(function (c) { return c.text || ''; }).join(' ').trim();
    return json_({ ok: true, say: said || 'Done.', actions: [], model: MODEL });
  }
  return json_({ ok: true, say: String(tool.input.say || ''), actions: Array.isArray(tool.input.actions) ? tool.input.actions : [], model: MODEL, usage: data.usage || null });
}

// A browser visit to the URL shows that the deployment works; it does nothing else.
function doGet() {
  return json_({ ok: true, hello: 'Home Hub assistant bridge. The hub POSTs here; nothing to see.' });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
