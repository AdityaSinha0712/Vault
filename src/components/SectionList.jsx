import { ChevronDown, ChevronRight } from 'lucide-react';
import { iconProps } from '../lib/icons.js';

export default function SectionList({
  groups,
  openKeys,
  forceOpen = false,
  onToggle,
  renderRow,
  renderGroupActions,
  renderGroupPanel,
}) {
  return (
    <div className="sections" aria-label="Message sections">
      {groups.map((group, groupIndex) => {
        const isOpen = forceOpen || openKeys.has(group.key);
        const bodyId = `section-body-${groupIndex}`;
        const count = group.messages.length;
        return (
          <section key={group.key} className={`section-group${isOpen ? ' is-open' : ''}`}>
            <div className="section-head">
              <button
                type="button"
                className="section-toggle"
                aria-expanded={isOpen}
                aria-controls={bodyId}
                onClick={() => onToggle(group.key)}
              >
                <span className="section-chevron">
                  {isOpen ? <ChevronDown {...iconProps} /> : <ChevronRight {...iconProps} />}
                </span>
                <span className={`section-name${group.isUngrouped ? ' is-ungrouped' : ''}`}>
                  {group.name}
                </span>
                <span className="section-count">
                  {count} {count === 1 ? 'message' : 'messages'}
                </span>
              </button>
              {renderGroupActions && (
                <div className="section-actions">{renderGroupActions(group, isOpen)}</div>
              )}
            </div>
            {renderGroupPanel?.(group)}
            {isOpen && (
              <ol id={bodyId} className="list section-list" aria-label={group.name}>
                {group.messages.map((message, index) =>
                  renderRow({ ...message, position: index + 1 }, index, group),
                )}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
