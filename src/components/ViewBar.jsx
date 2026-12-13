export default function ViewBar({
  viewMode,
  onChangeView,
  groupCount,
  allOpen,
  onToggleAll,
  searching,
}) {
  return (
    <div className="view-bar">
      <div className="segmented" role="group" aria-label="View mode">
        <button
          type="button"
          className={`segmented-btn${viewMode === 'sections' ? ' is-active' : ''}`}
          aria-pressed={viewMode === 'sections'}
          onClick={() => onChangeView('sections')}
        >
          Sections ({groupCount})
        </button>
        <button
          type="button"
          className={`segmented-btn${viewMode === 'all' ? ' is-active' : ''}`}
          aria-pressed={viewMode === 'all'}
          onClick={() => onChangeView('all')}
        >
          All messages
        </button>
      </div>
      {viewMode === 'sections' && !searching && groupCount > 0 && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={onToggleAll}>
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      )}
    </div>
  );
}
