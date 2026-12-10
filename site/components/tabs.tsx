'use client';

import { Children, isValidElement, type ReactElement, type ReactNode, useEffect, useId, useState } from 'react';

interface TabItemProps {
  readonly label: string;
  readonly children?: ReactNode;
}

/** One tab panel. Rendered by <Tabs>. */
export function TabItem({ children }: TabItemProps) {
  return <>{children}</>;
}

interface TabsProps {
  /** Tabs with the same key remember the same choice on every page (stored on this device only). */
  readonly syncKey?: string;
  readonly children?: ReactNode;
}

const EVENT = 'site-tabs-sync';

function readStored(key: string | undefined): string | undefined {
  if (!key) return undefined;
  try {
    return localStorage.getItem(`tabs:${key}`) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Accessible tab list. Every panel stays in the HTML, so search and no-JS readers see all of them. */
export function Tabs({ syncKey, children }: TabsProps) {
  const items = Children.toArray(children).filter(
    (child): child is ReactElement<TabItemProps> =>
      isValidElement<TabItemProps>(child) && typeof child.props.label === 'string',
  );
  const labels = items.map((item) => item.props.label);
  const [active, setActive] = useState(0);
  const id = useId();

  useEffect(() => {
    const apply = (label: string | undefined) => {
      const index = label ? labels.indexOf(label) : -1;
      if (index >= 0) setActive(index);
    };
    apply(readStored(syncKey));
    if (!syncKey) return;
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; label: string }>).detail;
      if (detail.key === syncKey) apply(detail.label);
    };
    window.addEventListener(EVENT, onSync);
    return () => window.removeEventListener(EVENT, onSync);
  }, [syncKey, labels]);

  const choose = (index: number) => {
    setActive(index);
    const label = labels[index];
    if (!syncKey || !label) return;
    try {
      localStorage.setItem(`tabs:${syncKey}`, label);
    } catch {
      // Storage can be blocked; the choice still applies on this page.
    }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { key: syncKey, label } }));
  };

  return (
    <div className="not-prose my-6 rounded-lg border">
      <div role="tablist" aria-label="Choose one" className="flex flex-wrap gap-1 border-b bg-muted/40 p-1">
        {items.map((item, index) => (
          <button
            key={item.props.label}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === active}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => choose(index)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') choose((index + 1) % items.length);
              if (event.key === 'ArrowLeft') choose((index - 1 + items.length) % items.length);
            }}
            className={`rounded-md px-3 py-1.5 font-medium text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              index === active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            {item.props.label}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item.props.label}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={index !== active}
          className="prose prose-neutral max-w-none p-4 dark:prose-invert"
        >
          {item.props.children}
        </div>
      ))}
    </div>
  );
}
