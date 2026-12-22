// The user group the left menu is built for (same idea as the Masterdata template's
// useUserGroupStore, without zustand). The menu always follows one group: "Merge Menu"
// (every group at once) is not offered, so a stored "Merge Menu" counts as "not chosen yet"
// and the user dropdown picks the user's first group that has menus in this app.
import { useSyncExternalStore } from 'react'

export const MERGE_MENU_GROUP = 'Merge Menu'

const STORAGE_KEY = 'vendor-selected-user-group'

const readStoredGroup = (): string => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) || ''

    return stored === MERGE_MENU_GROUP ? '' : stored
  } catch {
    return ''
  }
}

let state = { group: readStoredGroup(), resolved: false }
const listeners = new Set<() => void>()

const update = (next: Partial<typeof state>) => {
  state = { ...state, ...next }
  listeners.forEach(listener => listener())
}

export const getSelectedUserGroup = () => state.group

export const setSelectedUserGroup = (group: string) => {
  const next = group === MERGE_MENU_GROUP ? '' : group || ''

  if (next === state.group) return

  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Storage blocked: the choice still applies until the page is reloaded.
  }

  update({ group: next })
}

// Set by the user dropdown once the user's groups are known, even when the user has none.
export const markUserGroupsResolved = () => {
  if (!state.resolved) update({ resolved: true })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export const useSelectedUserGroup = () => useSyncExternalStore(subscribe, getSelectedUserGroup, getSelectedUserGroup)

const getResolved = () => state.resolved

export const useUserGroupsResolved = () => useSyncExternalStore(subscribe, getResolved, getResolved)
