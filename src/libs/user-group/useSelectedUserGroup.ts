// The user group the left menu is built for (same idea as the Masterdata template's
// useUserGroupStore, without zustand). 'Merge Menu' = every group the user has in this app.
import { useSyncExternalStore } from 'react'

export const MERGE_MENU_GROUP = 'Merge Menu'

const STORAGE_KEY = 'vendor-selected-user-group'

const readStoredGroup = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEY) || MERGE_MENU_GROUP
  } catch {
    return MERGE_MENU_GROUP
  }
}

let selectedGroup = readStoredGroup()
const listeners = new Set<() => void>()

export const getSelectedUserGroup = () => selectedGroup

export const setSelectedUserGroup = (group: string) => {
  const next = group || MERGE_MENU_GROUP

  if (next === selectedGroup) return
  selectedGroup = next

  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Storage blocked: the choice still applies until the page is reloaded.
  }

  listeners.forEach(listener => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export const useSelectedUserGroup = () => useSyncExternalStore(subscribe, getSelectedUserGroup, getSelectedUserGroup)
