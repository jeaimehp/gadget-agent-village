'use strict';
// Other coding agents, translated into the same events Claude Code sends. Codex and Muse Code already speak that format;
// Antigravity has its own. OpenCode is translated by its plugin, hooks/opencode-village.js.
const WHO = { codex: 'Codex', opencode: 'OpenCode', muse: 'Muse Code', agy: 'Antigravity', cursor: 'Cursor Agent' };
const NAMES = { shell: 'Bash', bash: 'Bash', run_command: 'Bash', run_terminal_command: 'Bash', run_terminal_cmd: 'Bash', manage_task: 'Bash', exec_command: 'Bash', bash_input: 'Bash', read: 'Read', read_file: 'Read', view_file: 'Read', list: 'LS', ls: 'LS', list_dir: 'LS', glob: 'Glob', grep: 'Grep', skill: 'Skill',
  edit: 'Edit', edit_file: 'Edit', search_replace: 'Edit', delete: 'Edit', replace_file_content: 'Edit', multi_edit: 'Edit', patch: 'Edit', apply_patch: 'Edit', write: 'Write', write_file: 'Write', write_to_file: 'Write', todowrite: 'TodoWrite', update_plan: 'TodoWrite',
  webfetch: 'WebFetch', web_fetch: 'WebFetch', websearch: 'WebSearch', web_search: 'WebSearch', search_web: 'WebSearch', task: 'Agent', subagent: 'Agent', agent: 'Agent', spawn_agent: 'Agent', spawn_subagent: 'Agent', invoke_subagent: 'Agent', send_message: 'SendMessage', question: 'AskUserQuestion', ask_question: 'AskUserQuestion', request_user_input: 'AskUserQuestion' };
const toolName = n => { n = String(n || ''); return Object.hasOwn(NAMES, n.toLowerCase()) ? NAMES[n.toLowerCase()] : n; };
function input(i) {
  i = i && typeof i === 'object' ? i : {}; const o = Object.assign({}, i), sub = Array.isArray(i.Subagents) && i.Subagents[0] || {};
  o.file_path = i.file_path || i.filePath || i.path || i.Path || (/^\*\*\* (?:Update|Add|Delete) File: (.+)$/m.exec(String(i.command || i.patchText || '')) || [])[1];
  o.description = i.description || i.toolSummary || sub.Role; o.subagent_type = i.subagent_type || i.agent || sub.TypeName; return o;
}
function agy(e) {
  const root = e.rootConversationId || e.conversationId, o = { session_id: root, cwd: e.cwd || (e.workspacePaths || [])[0], model: e.modelName, prompt: e.lastUserInput };
  if (root !== e.conversationId) { o.agent_id = e.conversationId; o.agent_type = 'helper'; }
  const c = e.toolCall || {}; o.tool_name = c.name; o.tool_input = c.args;
  switch (e.hookEventName) {
    case 'SessionStart': o.hook_event_name = 'SessionStart'; break;
    // The village only hears about a tool after it ran. Some versions treat any answer to a before-hook as a no, so there isn't one.
    case 'PostToolUse': o.hook_event_name = !c.name || c.name === 'ask_question' ? 'Thinking' : 'PreToolUse'; break;
    case 'PreInvocation': o.hook_event_name = e.invocationNum === 0 && !o.agent_id ? 'UserPromptSubmit' : 'Working'; break;
    case 'Stop': o.hook_event_name = o.agent_id ? 'SubagentStop' : e.fullyIdle === false ? 'Thinking' : e.terminationReason === 'ERROR' ? 'StopFailure' : e.terminationReason === 'USER_CANCELED' ? 'Interrupt' : 'Stop'; break;
    default: return null;
  }
  return o;
}
// Cursor's agent comes in two versions. The new one, Grok Build, reads Claude Code's own hooks and sends nearly the same events, with a hookEventName as well.
// The older one and the Cursor app send their own. There, a helper is a separate conversation, and only its transcript's path (PARENT/subagents/ID.jsonl) says whose it is.
const known = new Map(); // conversation -> { said, kids }
const isCursor = e => !!e && typeof e === 'object' && (typeof e.cursor_version === 'string' || typeof e.hookEventName === 'string' && typeof e.sessionId === 'string');
function cursor(e) {
  if (!e.cursor_version) {
    if (e.hook_event_name !== 'StopCancelled') return Object.assign({}, e, { session_id: e.session_id || e.sessionId });
    return e.subagentType || e.agent_type ? null : { session_id: e.session_id || e.sessionId, cwd: e.cwd, hook_event_name: 'Interrupt' };
  }
  const id = e.conversation_id || e.session_id, root = (/([^/]+)\/subagents\/[^/]+$/.exec(e.transcript_path || '') || [])[1] || id, name = String(e.hook_event_name).replace(/^./, c => c.toLowerCase()); if (typeof id !== 'string') return null;
  // A helper's first event doesn't say it's one. Wait for the next, so it never gets a house of its own.
  if (!known.has(root)) { if (root === id && !e.transcript_path && !/^(sessionStart|beforeSubmitPrompt|userPromptSubmit)$/.test(name)) return null; known.set(root, { said: '', kids: [] }); if (known.size > 200) known.delete(known.keys().next().value); }
  const k = known.get(root), o = { session_id: root, cwd: (e.workspace_roots || [])[0] || e.cwd, model: e.model === 'default' ? 'Auto' : e.model }, as = n => Object.assign(o, { hook_event_name: n });
  if (root !== id) { o.agent_id = id; o.agent_type = 'helper'; if (!k.kids.includes(id)) k.kids.push(id); }
  switch (name) {
    case 'sessionStart': return k.asked ? null : as('SessionStart');
    case 'beforeSubmitPrompt': case 'userPromptSubmit': k.asked = true; k.said = ''; o.prompt = e.prompt; return as('UserPromptSubmit');
    case 'postToolUse': // like Antigravity, it's only heard from after a tool ran
      if (toolName(e.tool_name) === 'Agent' && !o.agent_id) { if (!k.kids.length) return as('Thinking'); o.agent_id = k.kids.shift(); return as('SubagentStop'); }
      o.tool_name = e.tool_name; o.tool_input = e.tool_input; return as('PreToolUse');
    case 'postToolUseFailure': return as('Working');
    case 'afterAgentThought': return as('Thinking');
    case 'afterAgentResponse': if (!o.agent_id) k.said = String(e.text || '').slice(-400); return as('Working');
    case 'stop': if (o.agent_id) return as('SubagentStop'); o.last_assistant_message = k.said; return as(e.status === 'aborted' ? 'Interrupt' : e.status === 'error' ? 'StopFailure' : 'Stop');
    case 'sessionEnd': if (o.agent_id) return as('SubagentStop'); known.delete(root); return as('SessionEnd');
    default: return null;
  }
}
function translate(who, e, ev) {
  if (!Object.hasOwn(WHO, who) || !e || typeof e !== 'object') return null;
  if (who === 'agy') e = agy(Object.assign({}, e, { hookEventName: e.hookEventName || ev })); // older versions leave the name out
  if (who === 'cursor') e = cursor(e);
  if (!e || typeof e.session_id !== 'string') return null;
  const o = Object.assign({}, e, { who, session_id: who + ':' + e.session_id }); delete o.transcript_path; // only Claude's log format is known
  if (e.tool_name) { o.tool_name = toolName(e.tool_name); o.tool_input = input(e.tool_input); }
  return o;
}
module.exports = { WHO, translate, isCursor };
