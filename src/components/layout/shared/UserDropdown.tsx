// React Imports
import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'

// Next Imports
import { useParams } from 'react-router'

// MUI Imports
import Avatar from '@mui/material/Avatar'
import Popper from '@mui/material/Popper'
import Fade from '@mui/material/Fade'
import Paper from '@mui/material/Paper'
import ClickAwayListener from '@mui/material/ClickAwayListener'
import MenuList from '@mui/material/MenuList'
import Typography from '@mui/material/Typography'
import Divider from '@mui/material/Divider'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'

// Third-party Imports

// Type Imports
import type { Locale } from '@configs/i18n'

// Hook Imports
import { useSettings } from '@core/hooks/useSettings'

// Util Imports
import { getLocalizedUrl } from '@/utils/i18n'
import { deleteUserDataInCookies, getUserData } from '@/utils/user-profile/userLoginProfile'
import { UserProps } from '@/utils/types/UserType'
import { ImageEmployeeFromURL } from '@/libs/react-query/hooks/common-system/useImageData'
import { useNavigate } from 'react-router'
import MenuService from '@/services/security-center-system/MenuServices'
import UserProfileSettingProgramServices from '@/services/common-system/UserProfileSettingProgramServices'
import {
  MERGE_MENU_GROUP,
  markUserGroupsResolved,
  setSelectedUserGroup,
  useSelectedUserGroup
} from '@/libs/user-group/useSelectedUserGroup'

const APPLICATION_ID = `${import.meta.env.VITE_APPLICATION_ID}`

// The saved setting may come back as an object or as a JSON string.
type SavedUserGroupData = { userGroupData?: { userGroup?: string } }

const readSavedUserGroup = (row?: { USER_PROFILE_SETTING_APPLICATION_DATA?: string | SavedUserGroupData }): string => {
  try {
    const raw = row?.USER_PROFILE_SETTING_APPLICATION_DATA
    const data: SavedUserGroupData | undefined = typeof raw === 'string' ? JSON.parse(raw) : raw

    return String(data?.userGroupData?.userGroup ?? '').trim()
  } catch {
    return ''
  }
}

const UserDropdown = () => {
  // States
  const [open, setOpen] = useState(false)
  const [userData, setUserData] = useState<UserProps>()
  const [small, setSmall] = useState('')
  const [large, setLarge] = useState('')
  const [isOpenModel, setIsOpenModel] = useState(false)
  const [userGroups, setUserGroups] = useState<string[]>([])
  const [userGroupsLoaded, setUserGroupsLoaded] = useState(false)
  const [savedGroupLoaded, setSavedGroupLoaded] = useState(false)
  const selectedUserGroup = useSelectedUserGroup()
  const pickedUserGroupRef = useRef(false)

  // Effect
  useEffect(() => {}, [])

  useEffect(() => {
    const dataItem = getUserData()
    setUserData(dataItem)
    ImageEmployeeFromURL(dataItem?.EMPLOYEE_CODE ?? '', setSmall, setLarge)
  }, [])

  // The user's groups that have menus in this application, for the user group picker.
  // Groups without any menu here (e.g. Employee) are left out: choosing one would show Home only.
  useEffect(() => {
    let active = true
    const dataItem = getUserData()
    const userName = dataItem?.USER_NAME || dataItem?.EMPLOYEE_CODE || ''

    if (!userName) {
      markUserGroupsResolved()
      return
    }

    const hasMenus = (groupName: string) =>
      MenuService.getMenuMergeUserGroupByUserNameAndApplicationId(
        JSON.stringify({ APPLICATION_ID, USER_NAME: userName, USER_GROUP_NAME: groupName })
      )
        .then(res => (res?.data?.ResultOnDb ?? []).length > 0)
        .catch(() => true) // unknown: keep the group rather than hide it

    MenuService.getUserGroupByUsernameAndApplication({ USER_NAME: userName, APPLICATION_ID })
      .then(async res => {
        const groups: { USER_GROUP_NAME?: string }[] = res?.data?.ResultOnDb ?? []
        const names = Array.from(new Set(groups.map(group => String(group?.USER_GROUP_NAME ?? '').trim()).filter(Boolean)))
        const withMenus = await Promise.all(names.map(hasMenus))

        if (!active) return
        setUserGroups(names.filter((_, index) => withMenus[index]))
        setUserGroupsLoaded(true)
      })
      .catch(error => {
        console.error('Load user groups failed:', error)
        markUserGroupsResolved()
      })

    return () => {
      active = false
    }
  }, [])

  // The group picked last time (saved in the common system, so it follows the user across browsers).
  useEffect(() => {
    const userId = getUserData()?.USER_ID

    if (!userId) {
      setSavedGroupLoaded(true)
      return
    }

    UserProfileSettingProgramServices.getUserGroupByUserIdAndApplicationId({ USER_ID: `${userId}`, APPLICATION_ID })
      .then(res => {
        const rows = (res as { data?: { ResultOnDb?: Parameters<typeof readSavedUserGroup>[0][] } })?.data?.ResultOnDb
        const saved = readSavedUserGroup(rows?.[0])

        // A saved "Merge Menu" is no longer an option; the check below picks the first group instead.
        if (saved && saved !== MERGE_MENU_GROUP && !pickedUserGroupRef.current) setSelectedUserGroup(saved)
      })
      .catch(error => console.error('Load saved user group failed:', error))
      .finally(() => setSavedGroupLoaded(true))
  }, [])

  // No group chosen yet, or one the user is no longer in (or that has no menus here): use the first group.
  useEffect(() => {
    if (!userGroupsLoaded || !savedGroupLoaded) return
    if (userGroups.length > 0 && !userGroups.includes(selectedUserGroup)) {
      setSelectedUserGroup(userGroups[0])
    }
    markUserGroupsResolved()
  }, [userGroupsLoaded, savedGroupLoaded, userGroups, selectedUserGroup])

  const handleSelectUserGroup = (group: string) => {
    pickedUserGroupRef.current = true
    setSelectedUserGroup(group)
    setOpen(false)

    const userId = getUserData()?.USER_ID

    if (!userId) return

    UserProfileSettingProgramServices.createUserGroupApplication({
      USER_ID: userId,
      APPLICATION_ID,
      USER_PROFILE_SETTING_APPLICATION_DATA: { userGroupData: { userGroup: group } }
    }).catch(error => console.error('Save user group failed:', error))
  }

  // Refs
  const anchorRef = useRef<HTMLDivElement>(null)

  // Hooks
  //const router = useRouter()
  const navigate = useNavigate()

  // const { data: session } = useSession()
  const { settings } = useSettings()
  const params = useParams()
  const locale = params?.lang ?? 'en'

  const handleDropdownOpen = () => {
    !open ? setOpen(true) : setOpen(false)
  }

  const handleDropdownClose = (event?: MouseEvent<HTMLLIElement> | (MouseEvent | TouchEvent), url?: string) => {
    if (url) {
      navigate(getLocalizedUrl(url, locale as Locale))
    }

    if (anchorRef.current && anchorRef.current.contains(event?.target as HTMLElement)) {
      return
    }

    setOpen(false)
  }

  const handleUserLogout = async () => {
    try {
      // Sign out from the app
      deleteUserDataInCookies()
      navigate(import.meta.env.VITE_BASE_WEB_APP_LOGIN_URL + '?continue=' + import.meta.env.VITE_BASE_WEB_APP_URL)
    } catch (error) {
      console.error(error)

      // Show above error in a toast like following
      // toastService.error((err as Error).message)
    }
  }

  return (
    <>
      <div className='flex flex-col mr-2 ml-2' onClick={handleDropdownOpen} style={{ cursor: 'pointer' }}>
        <Typography textAlign='right' color={'var(--primary-color)'} variant='body1'>
          {userData?.EMPLOYEE_CODE ?? ''}
        </Typography>
        <Typography variant='caption'>
          {userData?.FIRST_NAME ?? ''} {userData?.LAST_NAME.substring(0, 3) ?? ''}
        </Typography>
      </div>
      <Avatar
        ref={anchorRef}
        alt={userData?.EMPLOYEE_CODE ?? ''}
        src={small || ''}
        onClick={handleDropdownOpen}
        className='cursor-pointer'
        sx={{
          // width: 56,
          // height: 56,
          img: { objectFit: 'cover' } // ป้องกันการยืด/บีบ
        }}
      />
      <Popper
        open={open}
        transition
        disablePortal
        placement='bottom-end'
        anchorEl={anchorRef.current}
        className='min-is-[240px] !mbs-3 z-[1]'
      >
        {({ TransitionProps, placement }) => (
          <Fade
            {...TransitionProps}
            style={{
              transformOrigin: placement === 'bottom-end' ? 'right top' : 'left top'
            }}
          >
            <Paper className={settings.skin === 'bordered' ? 'border shadow-none' : 'shadow-lg'}>
              <ClickAwayListener onClickAway={e => handleDropdownClose(e as MouseEvent | TouchEvent)}>
                <MenuList>
                  <div className='flex items-center plb-2 pli-6 gap-2' tabIndex={-1}>
                    {/* <Avatar /> */}
                    <div className='flex items-start flex-col'>
                      <Typography className='font-medium' color='text.primary'>
                        {userData?.FIRST_NAME ?? ''} {userData?.LAST_NAME ?? ''.substring(0, 3)}
                      </Typography>
                      <Typography variant='caption'>
                        {userData?.SECTION_NAME +
                          '' +
                          ' - ' +
                          userData?.JOB_GRADE +
                          '' +
                          ' (' +
                          userData?.POSITION_NAME +
                          '' +
                          ')'}
                      </Typography>
                    </div>
                  </div>
                  <Divider className='mlb-1' />
                  <Typography variant='caption' color='text.secondary' className='block pli-6 pbs-1'>
                    User group (left menu)
                  </Typography>
                  {userGroups.map(group => (
                    <MenuItem
                      key={group}
                      className='mli-2 gap-3'
                      selected={selectedUserGroup === group}
                      onClick={() => handleSelectUserGroup(group)}
                    >
                      <i
                        className={selectedUserGroup === group ? 'tabler-circle-check' : 'tabler-circle'}
                        style={{ color: selectedUserGroup === group ? 'var(--mui-palette-primary-main)' : undefined }}
                      />
                      <Typography color='text.primary'>{group}</Typography>
                    </MenuItem>
                  ))}
                  <Divider className='mlb-1' />
                  <MenuItem className='mli-2 gap-3'>
                    <i className='tabler-user' />
                    <Typography color='text.primary'>My Profile</Typography>
                  </MenuItem>
                  <MenuItem className='mli-2 gap-3'>
                    <i className='tabler-settings' />
                    <Typography color='text.primary'>Settings</Typography>
                  </MenuItem>
                  <div className='flex items-center plb-2 pli-3'>
                    <Button
                      fullWidth
                      variant='contained'
                      color='error'
                      size='small'
                      endIcon={<i className='tabler-logout' />}
                      onClick={handleUserLogout}
                      sx={{ '& .MuiButton-endIcon': { marginInlineStart: 1.5 } }}
                    >
                      Logout
                    </Button>
                  </div>
                </MenuList>
              </ClickAwayListener>
            </Paper>
          </Fade>
        )}
      </Popper>
    </>
  )
}

export default UserDropdown
