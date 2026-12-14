 "use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "../next-router-compat";
import { api } from "../api/client.js";

function NotificationCenter({ notifications, label = "Notifications", scope = "default" }) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => new Set());
  const [dismissedIds, setDismissedIds] = useState(() => new Set());
  const [isHydrated, setIsHydrated] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");
  const [accountNotifications, setAccountNotifications] = useState([]);
  const centerRef = useRef(null);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const [popoverPosition, setPopoverPosition] = useState(null);
  const storagePrefix = `campusxcompany.${scope}`;
  const safeNotifications = useMemo(
    () => (Array.isArray(notifications) ? notifications.filter(Boolean) : []),
    [notifications]
  );
  const combinedNotifications = useMemo(() => [...accountNotifications, ...safeNotifications], [accountNotifications, safeNotifications]);
  const notificationEntries = useMemo(() => combinedNotifications.map((notification, index) => ({
    notification,
    id: String(notification.id || `${notification.title || "update"}-${index}`)
  })), [combinedNotifications]);
  const visibleNotifications = notificationEntries.filter(({ id }) => !dismissedIds.has(id));
  const unreadCount = visibleNotifications.filter((notification) =>
    !readIds.has(notification.id)
  ).length;
  const displayedUnreadCount = isHydrated ? unreadCount : 0;

  useEffect(() => {
    let current = true;
    const restorePreferences = async () => {
      try {
        const savedReadIds = JSON.parse(localStorage.getItem(`${storagePrefix}.readNotifications`) || "[]");
        const savedDismissedIds = JSON.parse(localStorage.getItem(`${storagePrefix}.dismissedNotifications`) || "[]");
        if (current) {
          setReadIds(new Set(Array.isArray(savedReadIds) ? savedReadIds : []));
          setDismissedIds(new Set(Array.isArray(savedDismissedIds) ? savedDismissedIds : []));
        }
      } catch (error) {
        console.error("Unable to restore notification preferences.", error);
      }
      if (!["college", "company"].includes(scope) ||
          !sessionStorage.getItem("campusxcompany.token")) return;
      try {
        const accountUpdates = await api.getUserNotifications();
        if (!current) return;
        setAccountNotifications(Array.isArray(accountUpdates) ? accountUpdates : []);
        const preferences = await api.getNotificationPreferences(scope);
        if (!current) return;
        setReadIds(new Set(preferences.readIds));
        setDismissedIds(new Set(preferences.dismissedIds));
        setPreferenceError("");
        try {
          localStorage.setItem(`${storagePrefix}.readNotifications`, JSON.stringify(preferences.readIds));
          localStorage.setItem(`${storagePrefix}.dismissedNotifications`, JSON.stringify(preferences.dismissedIds));
        } catch (error) {
          setPreferenceError("Preferences loaded, but could not be cached in this browser.");
          console.error("Unable to cache notification preferences.", error);
        }
      } catch (error) {
        if (!current) return;
        setPreferenceError(error.message);
        console.error("Unable to load notification preferences.", error);
      }
    };
    const restoreTimer = window.setTimeout(restorePreferences, 0);
    const hydrationTimer = window.setTimeout(() => setIsHydrated(true), 0);
    return () => {
      current = false;
      window.clearTimeout(restoreTimer);
      window.clearTimeout(hydrationTimer);
    };
  }, [scope, storagePrefix]);

  useEffect(() => {
    if (!["college", "company"].includes(scope) || !sessionStorage.getItem("campusxcompany.token")) return undefined;
    let current = true;
    const timer = window.setInterval(() => {
      api.getUserNotifications()
        .then((updates) => { if (current) setAccountNotifications(Array.isArray(updates) ? updates : []); })
        .catch((error) => console.error("Unable to refresh organization notifications.", error));
    }, 30_000);
    return () => { current = false; window.clearInterval(timer); };
  }, [scope]);

  useEffect(() => {
    if (!open) return undefined;

    const updatePopoverPosition = () => {
      const trigger = triggerRef.current?.getBoundingClientRect();
      if (!trigger) return;

      const viewportWidth = document.documentElement.clientWidth;
      const width = Math.min(390, viewportWidth - 24);
      const right = Math.max(12, viewportWidth - trigger.right);
      setPopoverPosition({
        top: trigger.bottom + 12,
        right: Math.min(right, viewportWidth - width - 12),
        width
      });
    };
    const handlePointerDown = (event) => {
      const clickedTrigger = centerRef.current?.contains(event.target);
      const clickedPopover = popoverRef.current?.contains(event.target);
      if (!clickedTrigger && !clickedPopover) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePopoverPosition);
    window.addEventListener("scroll", updatePopoverPosition, true);
    updatePopoverPosition();
    const positionFrame = window.requestAnimationFrame(updatePopoverPosition);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePopoverPosition);
      window.removeEventListener("scroll", updatePopoverPosition, true);
      window.cancelAnimationFrame(positionFrame);
    };
  }, [open]);

  const persistIds = (key, ids) => {
    try {
      localStorage.setItem(key, JSON.stringify([...ids]));
    } catch (error) {
      console.error("Unable to save notification preferences.", error);
    }
    const read = key.endsWith(".readNotifications") ? [...ids] : [...readIds];
    const dismissed = key.endsWith(".dismissedNotifications") ? [...ids] : [...dismissedIds];
    if (["college", "company"].includes(scope) &&
        sessionStorage.getItem("campusxcompany.token")) {
      api.saveNotificationPreferences(scope, {
        readIds: read.slice(-500),
        dismissedIds: dismissed.slice(-500)
      }).then(() => setPreferenceError(""))
        .catch((error) => {
          setPreferenceError(error.message);
          console.error("Unable to sync notification preferences.", error);
        });
    }
  };

  const markAllRead = () => {
    const nextReadIds = new Set(readIds);
    visibleNotifications.forEach(({ id }) => {
      nextReadIds.add(id);
    });
    setReadIds(nextReadIds);
    persistIds(`${storagePrefix}.readNotifications`, nextReadIds);
  };

  const dismissNotification = (id) => {
    const nextDismissedIds = new Set(dismissedIds);
    nextDismissedIds.add(id);
    setDismissedIds(nextDismissedIds);
    persistIds(`${storagePrefix}.dismissedNotifications`, nextDismissedIds);
  };

  const markRead = (id) => {
    const nextReadIds = new Set(readIds);
    nextReadIds.add(id);
    setReadIds(nextReadIds);
    persistIds(`${storagePrefix}.readNotifications`, nextReadIds);
  };

  const restoreDismissed = () => {
    setDismissedIds(new Set());
    persistIds(`${storagePrefix}.dismissedNotifications`, new Set());
  };

  return (
    <div className="notification-center" ref={centerRef}>
      <button
        className="notification-trigger"
        ref={triggerRef}
        type="button"
        aria-label={`${label}${displayedUnreadCount ? `, ${displayedUnreadCount} updates` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true" className="notification-bell">🔔</span>
        <span>{label}</span>
        {displayedUnreadCount > 0 && <span className="notification-count">{displayedUnreadCount}</span>}
      </button>

      {open && createPortal(
        <section
          className="notification-popover"
          ref={popoverRef}
          aria-label={label}
          style={popoverPosition || undefined}
        >
          <div className="notification-popover-heading">
            <div>
              <h2>Notifications</h2>
              <span>{unreadCount ? `${unreadCount} unread` : "All caught up"}</span>
            </div>
            <div className="notification-heading-actions">
              {unreadCount > 0 && (
                <button type="button" className="notification-mark-read" onClick={markAllRead}>
                  Mark all read
                </button>
              )}
              <button type="button" className="notification-close" aria-label="Close notifications" onClick={() => setOpen(false)}>×</button>
            </div>
          </div>
          {preferenceError && <p className="notification-sync-error" role="alert">{preferenceError}</p>}
          {visibleNotifications.length === 0 ? (
            <div className="notification-empty">
              <span className="notification-empty-icon" aria-hidden="true">✓</span>
              <strong>You’re all caught up</strong>
              <p>New updates will appear here.</p>
              {(safeNotifications.length > 0 || accountNotifications.length > 0) && dismissedIds.size > 0 && (
                <button type="button" className="notification-restore" onClick={restoreDismissed}>
                  Restore dismissed updates
                </button>
              )}
            </div>
          ) : (
            <div className="notification-list">
              {visibleNotifications.map(({ notification, id }) => {
                const isRead = readIds.has(id);
                return (
                <article
                  className={`notification-item notification-${notification.tone || "info"}${isRead ? " is-read" : ""}`}
                  key={id}
                >
                  <span className="notification-status-dot" aria-hidden="true" />
                  <div className="notification-item-content">
                    <strong>{notification.title || "New update"}</strong>
                    <p>{notification.message || "No details available."}</p>
                  </div>
                  <div className="notification-item-actions">
                    {notification.to && (
                      <Link to={notification.to} onClick={() => { markRead(id); setOpen(false); }}>
                        View
                      </Link>
                    )}
                    <button type="button" aria-label={`Dismiss ${notification.title || "notification"}`} onClick={() => dismissNotification(id)}>
                      ×
                    </button>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </section>,
        document.body
      )}
    </div>
  );
}

export default NotificationCenter;
