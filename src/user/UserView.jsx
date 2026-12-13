import { useMemo, useState } from 'react';
import Header from '../components/Header.jsx';
import ListStatus from '../components/ListStatus.jsx';
import SearchBox from '../components/SearchBox.jsx';
import SectionList from '../components/SectionList.jsx';
import ViewBar from '../components/ViewBar.jsx';
import { useMessages } from '../hooks/useMessages.js';
import { filterMessages, groupMessagesBySection } from '../lib/format.js';
import MessageRow from './MessageRow.jsx';

export default function UserView({ onLogout }) {
  const data = useMessages();
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState('sections'); // 'sections' | 'all'
  const [openKeys, setOpenKeys] = useState(() => new Set());

  const shown = useMemo(() => filterMessages(data.messages, query), [data.messages, query]);
  const groups = useMemo(() => groupMessagesBySection(shown), [shown]);
  const searching = query !== '';
  const allOpen = groups.length > 0 && groups.every((g) => openKeys.has(g.key));

  function toggleGroup(key) {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    if (allOpen) {
      setOpenKeys(new Set());
    } else {
      setOpenKeys(new Set(groups.map((g) => g.key)));
    }
  }

  return (
    <>
      <Header role="user" onLogout={onLogout} />
      <main className="wrap">
        <div className="toolbar">
          <SearchBox value={query} onChange={setQuery} shown={shown.length} total={data.messages.length} />
        </div>

        {shown.length > 0 && (
          <ViewBar
            viewMode={viewMode}
            onChangeView={setViewMode}
            groupCount={groups.length}
            allOpen={allOpen}
            onToggleAll={toggleAll}
            searching={searching}
          />
        )}

        <ListStatus data={data} shownCount={shown.length} query={query} role="user" />

        {shown.length > 0 && viewMode === 'sections' && (
          <SectionList
            groups={groups}
            openKeys={openKeys}
            forceOpen={searching}
            onToggle={toggleGroup}
            renderRow={(message) => <MessageRow key={message.id} message={message} />}
          />
        )}

        {shown.length > 0 && viewMode === 'all' && (
          <ol className="list" aria-label="Saved messages">
            {shown.map((message) => (
              <MessageRow key={message.id} message={message} showSection />
            ))}
          </ol>
        )}
      </main>
    </>
  );
}
