import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import Header from '../components/Header.jsx';
import ListStatus from '../components/ListStatus.jsx';
import SearchBox from '../components/SearchBox.jsx';
import SectionList from '../components/SectionList.jsx';
import ViewBar from '../components/ViewBar.jsx';
import { useMessages } from '../hooks/useMessages.js';
import { describeError } from '../lib/errors.js';
import {
  filterMessages,
  getSectionNames,
  groupMessagesBySection,
  normalizeSection,
  UNGROUPED_KEY,
} from '../lib/format.js';
import { iconProps } from '../lib/icons.js';
import { describeDifference } from '../lib/verify.js';
import AdminRow from './AdminRow.jsx';
import MessageEditor, { MAX_SECTION } from './MessageEditor.jsx';
import { assignSection, createMessage, deleteMessage, saveOrder, updateMessage } from './adminApi.js';

function saveNotice(result, verb) {
  if (!result.checked) {
    return { kind: 'ok', text: `${verb}. The server copy couldn't be re-read to verify it, but the save went through.` };
  }
  if (result.identical) {
    return { kind: 'ok', text: `${verb}. The stored copy is byte-identical to what you entered (${result.expectedBytes} bytes).` };
  }
  return { kind: 'error', text: `${verb}, but the stored copy differs from what you entered. ${describeDifference(result)}` };
}

function sectionKeyFor(section) {
  const clean = normalizeSection(section);
  return clean === '' ? UNGROUPED_KEY : clean;
}

export default function AdminView({ onLogout }) {
  const data = useMessages();
  const { messages } = data;
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState('sections'); // 'sections' | 'all'
  const [openKeys, setOpenKeys] = useState(() => new Set());

  const [composing, setComposing] = useState(false);
  const [composerSection, setComposerSection] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState(null);
  const [movedId, setMovedId] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);

  // Clubbing (bulk-assign messages to a section)
  const [clubbing, setClubbing] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [targetSection, setTargetSection] = useState('');
  const [clubSaving, setClubSaving] = useState(false);

  // Inline section rename
  const [renamingKey, setRenamingKey] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState('');

  const addButtonRef = useRef(null);
  const wasComposing = useRef(false);

  const shown = useMemo(() => filterMessages(messages, query), [messages, query]);
  const groups = useMemo(() => groupMessagesBySection(shown), [shown]);
  const availableSections = useMemo(() => getSectionNames(messages), [messages]);
  const searching = query !== '';
  const ready = data.status === 'ready';
  const allOpen = groups.length > 0 && groups.every((g) => openKeys.has(g.key));

  useEffect(() => {
    if (wasComposing.current && !composing) addButtonRef.current?.focus();
    wasComposing.current = composing;
  }, [composing]);

  // Brief highlight on a moved row (transition itself is <150ms in CSS).
  useEffect(() => {
    if (!movedId) return undefined;
    const t = setTimeout(() => setMovedId(null), 500);
    return () => clearTimeout(t);
  }, [movedId]);

  // Prune selections if messages are deleted elsewhere.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(messages.map((m) => m.id));
      let changed = false;
      const next = new Set();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [messages]);

  function openGroup(key) {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }

  function toggleGroup(key) {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllGroups() {
    if (allOpen) {
      setOpenKeys(new Set());
    } else {
      setOpenKeys(new Set(groups.map((g) => g.key)));
    }
  }

  function startComposer(section = '') {
    setNotice(null);
    setClubbing(false);
    setRenamingKey(null);
    setComposerSection(section);
    setComposing(true);
  }

  async function handleCreate(title, content, section) {
    const order = messages.length > 0 ? messages[0].order - 1 : 0; // new messages go on top
    const result = await createMessage({ title, content, section, order });
    setComposing(false);
    openGroup(sectionKeyFor(section));
    setNotice(saveNotice(result, 'Saved'));
  }

  async function handleUpdate(id, title, content, section) {
    const result = await updateMessage(id, { title, content, section });
    setEditingId(null);
    openGroup(sectionKeyFor(section));
    setNotice(saveNotice(result, 'Changes saved'));
  }

  async function handleDelete(id) {
    await deleteMessage(id);
    if (editingId === id) setEditingId(null);
    setNotice({ kind: 'ok', text: 'Message deleted.' });
  }

  async function handleMove(id, direction, scopeMessages = messages) {
    const pos = scopeMessages.findIndex((m) => m.id === id);
    const targetPos = pos + direction;
    if (pos < 0 || targetPos < 0 || targetPos >= scopeMessages.length) return;

    const from = messages.findIndex((m) => m.id === id);
    const to = messages.findIndex((m) => m.id === scopeMessages[targetPos].id);
    if (from < 0 || to < 0) return;

    const next = messages.slice();
    [next[from], next[to]] = [next[to], next[from]];

    setMovedId(id);
    setFocusRequest({ id, direction, nonce: Date.now() });
    try {
      await saveOrder(next);
    } catch (err) {
      setNotice({ kind: 'error', text: `Couldn't save the new order. ${describeError(err)}` });
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleGroupSelect(group) {
    const groupIds = group.messages.map((m) => m.id);
    const allSelected = groupIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  async function handleClubSubmit(event) {
    event.preventDefault();
    if (clubSaving || selectedIds.size === 0) return;
    const clean = normalizeSection(targetSection);
    if (clean.length > MAX_SECTION) {
      setNotice({ kind: 'error', text: `Section name must be ${MAX_SECTION} characters or fewer.` });
      return;
    }
    setClubSaving(true);
    try {
      const count = selectedIds.size;
      await assignSection(Array.from(selectedIds), clean);
      setSelectedIds(new Set());
      setTargetSection('');
      openGroup(sectionKeyFor(clean));
      setNotice({
        kind: 'ok',
        text:
          clean === ''
            ? `Moved ${count} ${count === 1 ? 'message' : 'messages'} to Ungrouped.`
            : `Clubbed ${count} ${count === 1 ? 'message' : 'messages'} into “${clean}”.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: `Couldn't move messages. ${describeError(err)}` });
    } finally {
      setClubSaving(false);
    }
  }

  async function handleRenameSubmit(event, group) {
    event.preventDefault();
    if (renameSaving) return;
    const clean = normalizeSection(renameValue);
    if (clean.length > MAX_SECTION) {
      setRenameError(`Section name must be ${MAX_SECTION} characters or fewer.`);
      return;
    }
    if (clean === group.name) {
      setRenamingKey(null);
      return;
    }
    setRenameSaving(true);
    setRenameError('');
    try {
      const ids = group.messages.map((m) => m.id);
      await assignSection(ids, clean);
      setRenamingKey(null);
      openGroup(sectionKeyFor(clean));
      setNotice({
        kind: 'ok',
        text:
          clean === ''
            ? `Removed section “${group.name}” (messages moved to Ungrouped).`
            : `Renamed section “${group.name}” to “${clean}”.`,
      });
    } catch (err) {
      setRenameError(`Couldn't rename section. ${describeError(err)}`);
    } finally {
      setRenameSaving(false);
    }
  }

  function renderAdminRow(message, index, scopeMessages, showSection) {
    return (
      <AdminRow
        key={message.id}
        message={message}
        isFirst={index === 0}
        isLast={index === scopeMessages.length - 1}
        reorderDisabled={searching || !ready}
        editing={editingId === message.id}
        moved={movedId === message.id}
        focusRequest={focusRequest}
        showSection={showSection}
        availableSections={availableSections}
        selectable={clubbing}
        selected={selectedIds.has(message.id)}
        onToggleSelect={toggleSelect}
        onEdit={(id) => {
          setNotice(null);
          setEditingId(id);
        }}
        onCancelEdit={() => setEditingId(null)}
        onSave={handleUpdate}
        onDelete={handleDelete}
        onMove={(id, dir) => handleMove(id, dir, scopeMessages)}
      />
    );
  }

  return (
    <>
      <Header role="admin" onLogout={onLogout} />
      <main className="wrap">
        <div className="toolbar">
          <SearchBox value={query} onChange={setQuery} shown={shown.length} total={messages.length} />
          {!composing && messages.length > 0 && (
            <button
              type="button"
              id="club-messages-button"
              className={`btn${clubbing ? ' is-active-btn' : ''}`}
              aria-pressed={clubbing}
              onClick={() => {
                setNotice(null);
                setRenamingKey(null);
                setClubbing((prev) => {
                  if (prev) setSelectedIds(new Set());
                  return !prev;
                });
              }}
              disabled={!ready}
            >
              {clubbing ? 'Done clubbing' : 'Club messages'}
            </button>
          )}
          {!composing && (
            <button
              ref={addButtonRef}
              type="button"
              id="add-message-button"
              className="btn btn-primary"
              onClick={() => startComposer('')}
              disabled={!ready}
            >
              Add message
            </button>
          )}
          {searching && messages.length > 1 && <p className="toolbar-note">Clear the search to reorder.</p>}
        </div>

        {composing && (
          <section className="composer" aria-label="New message">
            <MessageEditor
              key={`new-${composerSection}`}
              idPrefix="new"
              heading={composerSection ? `New message in “${composerSection}”` : 'New message'}
              initialSection={composerSection}
              availableSections={availableSections}
              submitLabel="Save message"
              onSubmit={handleCreate}
              onCancel={() => setComposing(false)}
            />
          </section>
        )}

        {clubbing && (
          <form className="club-bar" onSubmit={handleClubSubmit} noValidate>
            <div className="club-bar-top">
              <span className="club-count">
                {selectedIds.size} {selectedIds.size === 1 ? 'message' : 'messages'} selected
              </span>
              <div className="club-select-actions">
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => setSelectedIds(new Set(shown.map((m) => m.id)))}
                  disabled={shown.length === 0}
                >
                  Select shown
                </button>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => setSelectedIds(new Set())}
                  disabled={selectedIds.size === 0}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="club-bar-controls">
              <label htmlFor="club-section-input" className="visually-hidden">
                Target section name
              </label>
              <input
                id="club-section-input"
                className="input"
                type="text"
                placeholder="Section name (leave blank to ungroup)"
                value={targetSection}
                onChange={(e) => setTargetSection(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <button
                type="submit"
                id="club-apply-button"
                className="btn btn-primary"
                disabled={selectedIds.size === 0 || clubSaving}
              >
                {clubSaving ? 'Moving…' : 'Move to section'}
              </button>
            </div>
            {availableSections.length > 0 && (
              <div className="section-chips" role="group" aria-label="Existing sections">
                {availableSections.map((name) => {
                  const active = normalizeSection(targetSection) === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      className={`chip${active ? ' is-selected' : ''}`}
                      onClick={() => setTargetSection(active ? '' : name)}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </form>
        )}

        {notice && (
          <div className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
            <p>{notice.text}</p>
            <button type="button" className="btn btn-quiet" id="dismiss-notice" onClick={() => setNotice(null)}>
              Dismiss
            </button>
          </div>
        )}

        {shown.length > 0 && (
          <ViewBar
            viewMode={viewMode}
            onChangeView={setViewMode}
            groupCount={groups.length}
            allOpen={allOpen}
            onToggleAll={toggleAllGroups}
            searching={searching}
          />
        )}

        <ListStatus data={data} shownCount={shown.length} query={query} role="admin" />

        {shown.length > 0 && viewMode === 'sections' && (
          <SectionList
            groups={groups}
            openKeys={openKeys}
            forceOpen={searching}
            onToggle={toggleGroup}
            renderGroupActions={(group) => {
              if (clubbing) {
                const allGroupSelected = group.messages.every((m) => selectedIds.has(m.id));
                return (
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    onClick={() => toggleGroupSelect(group)}
                  >
                    {allGroupSelected ? 'Unselect group' : 'Select group'}
                  </button>
                );
              }
              return (
                <>
                  {!group.isUngrouped && (
                    <button
                      type="button"
                      className="btn btn-icon btn-quiet"
                      title={`Rename ${group.name}`}
                      aria-label={`Rename section ${group.name}`}
                      onClick={() => {
                        setNotice(null);
                        if (renamingKey === group.key) {
                          setRenamingKey(null);
                        } else {
                          setRenamingKey(group.key);
                          setRenameValue(group.name);
                          setRenameError('');
                        }
                      }}
                    >
                      <Pencil {...iconProps} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-icon btn-quiet"
                    title={group.isUngrouped ? 'Add ungrouped message' : `Add message to ${group.name}`}
                    aria-label={group.isUngrouped ? 'Add ungrouped message' : `Add message to ${group.name}`}
                    onClick={() => startComposer(group.isUngrouped ? '' : group.name)}
                    disabled={!ready}
                  >
                    <Plus {...iconProps} />
                  </button>
                </>
              );
            }}
            renderGroupPanel={(group) => {
              if (renamingKey !== group.key) return null;
              return (
                <form className="section-rename" onSubmit={(e) => handleRenameSubmit(e, group)} noValidate>
                  <div className="section-rename-row">
                    <label htmlFor={`rename-input-${group.key}`} className="visually-hidden">
                      New section name
                    </label>
                    <input
                      id={`rename-input-${group.key}`}
                      className="input"
                      type="text"
                      value={renameValue}
                      placeholder="Section name (blank to ungroup)"
                      onChange={(e) => {
                        setRenameValue(e.target.value);
                        if (renameError) setRenameError('');
                      }}
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <button type="submit" className="btn btn-primary" disabled={renameSaving}>
                      {renameSaving ? 'Saving…' : 'Rename'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setRenamingKey(null)}
                      disabled={renameSaving}
                    >
                      Cancel
                    </button>
                  </div>
                  {renameError && (
                    <p className="field-error" role="alert">
                      {renameError}
                    </p>
                  )}
                </form>
              );
            }}
            renderRow={(message, index, group) => renderAdminRow(message, index, group.messages, false)}
          />
        )}

        {shown.length > 0 && viewMode === 'all' && (
          <ol className="list" aria-label="Saved messages">
            {shown.map((message, index) => renderAdminRow(message, index, shown, true))}
          </ol>
        )}
      </main>
    </>
  );
}
