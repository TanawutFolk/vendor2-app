import { useEffect, forwardRef, useRef, useState } from 'react'
import type { ReactElement, Ref } from 'react'
import { useDebounce } from 'react-use'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  CircularProgress,
  Grid,
  InputAdornment,
  Slide,
  Typography
} from '@mui/material'
import type { SlideProps } from '@mui/material'
import { useForm, Controller, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import DialogCloseButton from '@components/dialogs/DialogCloseButton'
import CustomTextField from '@components/mui/TextField'
import SelectCustom from '@components/react-select/SelectCustom'
import { useSaveAssignee } from '@/_workspace/react-query/hooks/useAssignees'
import AssigneesServices from '@/_workspace/services/_task-manager/AssigneesServices'
import RegisterRequestServices from '@/_workspace/services/_register-request/RegisterRequestServices'
import { ToastMessageError, ToastMessageSuccess } from '@/components/ToastMessage'
import AsyncSelectCustom from '@/components/react-select/AsyncSelectCustom'
import { z } from 'zod'
import { getUserData } from '@/utils/user-profile/userLoginProfile'
import type {
  GroupOption,
  GroupOptionSource,
  AddEditFormProps
} from '@/_workspace/types/_Employee-manager/EmployeeManagerTypes'

export type FormData = z.infer<typeof schema>

const schema = z.object({
  Assignees_id: z.number().optional(),
  empcode: z.string().trim().min(1, 'EmpCode is required'),
  empName: z.string().trim().min(1, 'Name is required'),
  empEmail: z.string().trim().min(1, 'Email is required').email('Invalid email format'),
  group_code: z.string().trim().min(1, 'Group is required'),
  group_name: z.string().trim().min(1, 'Group is required'),
  INUSE: z.number()
})

const defaultAssigneeFormValues: FormData = {
  Assignees_id: undefined,
  empcode: '',
  empName: '',
  empEmail: '',
  group_code: '',
  group_name: '',
  INUSE: 1
}

const Transition = forwardRef(function Transition(props: SlideProps & { children?: ReactElement }, ref: Ref<unknown>) {
  return <Slide direction='down' ref={ref} {...props} />
})

const inUseOptions = [
  { label: 'Active', value: 1 },
  { label: 'Inactive', value: 0 }
]

const normalizeInUse = (value: unknown) => {
  if (value === 0 || value === '0' || value === false) return 0
  return 1
}

const mapGroupOption = (item: GroupOptionSource): GroupOption => ({
  label: String(item.label || item.GROUP_NAME || item.value || item.GROUP_CODE || '').trim(),
  value: String(item.value || item.GROUP_CODE || '')
    .trim()
    .toUpperCase()
})

const AddEditForm = ({ open, onClose, onSaved, initialData }: AddEditFormProps) => {
  const user = getUserData()

  const onMutateSuccess = (resData: any) => {
    ToastMessageSuccess({ title: 'Save Assignee', message: resData?.Message || 'Saved successfully' })
    onSaved?.()
    onClose()
  }

  const onMutateError = (error: any) => {
    ToastMessageError({
      title: 'Save Assignee',
      message: error?.response?.data?.Message || error.message || 'Failed to save assignee'
    })
  }

  const { mutate: saveAssignee, isPending } = useSaveAssignee(onMutateSuccess, onMutateError)
  const [defaultGroupOptions, setDefaultGroupOptions] = useState<GroupOption[]>([])

  // Set only when the user types an employee code, so opening Edit keeps the saved name and email.
  const [lookup, setLookup] = useState({ empcode: '', seq: 0 })
  const [lookupMessage, setLookupMessage] = useState('')
  const [isLookingUp, setIsLookingUp] = useState(false)
  const lookupSeq = useRef(0)

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors }
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: defaultAssigneeFormValues
  })
  const watchedGroupCode = useWatch({ control, name: 'group_code' })
  const watchedGroupName = useWatch({ control, name: 'group_name' })

  useEffect(() => {
    lookupSeq.current += 1
    setLookup({ empcode: '', seq: lookupSeq.current })
    setLookupMessage('')
    setIsLookingUp(false)

    if (open) {
      if (initialData) {
        reset({
          Assignees_id: initialData.ASSIGNEES_TO_ID,
          empcode: initialData.EMPCODE || '',
          empName: initialData.EMPNAME || '',
          empEmail: initialData.EMPEMAIL || '',
          group_code: initialData.GROUP_CODE || '',
          group_name: initialData.GROUP_NAME || '',
          INUSE: normalizeInUse(initialData.INUSE)
        })
      } else {
        reset(defaultAssigneeFormValues)
      }
    }
  }, [open, initialData, reset])

  useEffect(() => {
    let isMounted = true

    if (!open) {
      setDefaultGroupOptions([])
      return
    }

    AssigneesServices.getGroups({ KEYWORD: '' })
      .then(res => {
        if (!isMounted) return
        const options = (res.data?.ResultOnDb || []).map(mapGroupOption)
        setDefaultGroupOptions(options)
      })
      .catch(() => {
        if (isMounted) setDefaultGroupOptions([])
      })

    return () => {
      isMounted = false
    }
  }, [open])

  const handleEmpcodeChange = (value: string) => {
    lookupSeq.current += 1
    setLookup({ empcode: value.trim().toUpperCase(), seq: lookupSeq.current })
    setLookupMessage('')
    setIsLookingUp(false)
    setValue('empName', '')
    setValue('empEmail', '')
  }

  // Same person directory lookup as Action Required / GPR C: employee code -> name and email.
  useDebounce(
    () => {
      const { empcode, seq } = lookup

      if (!open || !empcode || seq !== lookupSeq.current) return
      setIsLookingUp(true)

      RegisterRequestServices.resolveEmployeeProfile({ EMPCODE: empcode })
        .then(response => {
          if (seq !== lookupSeq.current) return

          const profile = response.data?.ResultOnDb
          if (!response.data?.Status || !profile?.name) {
            setLookupMessage(response.data?.Message || `Employee code not found: ${empcode}`)
            return
          }

          setValue('empcode', empcode, { shouldValidate: true })
          setValue('empName', profile.name, { shouldValidate: true })
          setValue('empEmail', profile.email || '', { shouldValidate: true })
        })
        .catch(error => {
          if (seq !== lookupSeq.current) return
          setLookupMessage(error?.response?.data?.Message || error?.message || 'Failed to find the employee')
        })
        .finally(() => {
          if (seq === lookupSeq.current) setIsLookingUp(false)
        })
    },
    450,
    [lookup, open]
  )

  const onSubmit = (data: FormData) => {
    saveAssignee({
      ASSIGNEES_TO_ID: data.Assignees_id,
      EMPCODE: data.empcode,
      EMPNAME: data.empName,
      EMPEMAIL: data.empEmail,
      GROUP_CODE: data.group_code,
      GROUP_NAME: data.group_name,
      CREATE_BY: user?.EMPLOYEE_CODE || 'SYSTEM',
      UPDATE_BY: user?.EMPLOYEE_CODE || 'SYSTEM',
      INUSE: normalizeInUse(data.INUSE)
    })
  }

  const loadGroupOptions = async (inputValue: string) => {
    const res = await AssigneesServices.getGroups({ KEYWORD: inputValue || '' })
    const options = (res.data?.ResultOnDb || []).map(mapGroupOption)
    setDefaultGroupOptions(prev => {
      const map = new Map<string, GroupOption>()
      ;[...prev, ...options].forEach(item => {
        if (item?.value) map.set(item.value, item)
      })
      return Array.from(map.values())
    })
    return options
  }

  return (
    <Dialog
      maxWidth='sm'
      fullWidth={true}
      onClose={(event, reason) => {
        if (reason !== 'backdropClick') {
          onClose()
        }
      }}
     TransitionComponent={Transition}
      keepMounted
      open={open}
      PaperProps={{ component: 'form', onSubmit: handleSubmit(onSubmit) }}
      sx={{
        '& .MuiDialog-paper': { overflow: 'visible' },
        '& .MuiDialog-container': { justifyContent: 'center', alignItems: 'flex-start' }
      }}
    >
      <DialogTitle>
        <Typography variant='h5' component='span'>
          {initialData ? 'Edit Assignee' : 'Add New Assignee'}
        </Typography>
        <DialogCloseButton onClick={onClose} disableRipple>
          <i className='tabler-x' />
        </DialogCloseButton>
      </DialogTitle>
      <DialogContent>
        <Grid className='z-100000000' container spacing={4}>
          {/* Employee Code is short: a quarter of the row; Name takes the rest. */}
          <Grid item xs={12} sm={3}>
            <Controller
              name='empcode'
              control={control}
              render={({ field }) => (
                <CustomTextField
                  {...field}
                  fullWidth
                  label='Employee Code'
                  placeholder='S00000'
                  onChange={event => {
                    field.onChange(event)
                    handleEmpcodeChange(event.target.value)
                  }}
                  error={!!errors.empcode || !!lookupMessage}
                  helperText={errors.empcode?.message || lookupMessage}
                  InputProps={{
                    endAdornment: isLookingUp ? (
                      <InputAdornment position='end'>
                        <CircularProgress size={16} />
                      </InputAdornment>
                    ) : undefined
                  }}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} sm={9}>
            <Controller
              name='empName'
              control={control}
              render={({ field }) => (
                <CustomTextField
                  {...field}
                  fullWidth
                  label='Name'
                  error={!!errors.empName}
                  helperText={errors.empName?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12}>
            <Controller
              name='empEmail'
              control={control}
              render={({ field }) => (
                <CustomTextField
                  {...field}
                  fullWidth
                  label='Email'
                  error={!!errors.empEmail}
                  helperText={errors.empEmail?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Controller
              name='group_code'
              control={control}
              render={({ field }) => (
                <div className='flex flex-col'>
                  <AsyncSelectCustom
                    classNamePrefix='select'
                    label='Group'
                    cacheOptions
                    defaultOptions={defaultGroupOptions}
                    loadOptions={loadGroupOptions}
                    value={
                      watchedGroupCode
                        ? defaultGroupOptions.find(option => option.value === watchedGroupCode) || {
                            value: watchedGroupCode,
                            label: watchedGroupName || watchedGroupCode
                          }
                        : null
                    }
                    onChange={(val: GroupOption | null) => {
                      field.onChange(val?.value || '')
                      setValue('group_name', val?.label || '')
                    }}
                  />
                  {errors.group_code && <span className='text-xs text-error mt-1'>{errors.group_code.message}</span>}
                </div>
              )}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Controller
              name='INUSE'
              control={control}
              render={({ field }) => (
                <SelectCustom
                  classNamePrefix='select'
                  label='Status'
                  options={inUseOptions}
                  value={inUseOptions.find(o => o.value === normalizeInUse(field.value)) || null}
                  onChange={(val: { value: number } | null) => field.onChange(normalizeInUse(val?.value))}
                />
              )}
            />
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions sx={{ justifyContent: 'flex-start' }}>
        <Button type='submit' variant='contained' color='success' disabled={isPending}>
          {isPending ? 'Saving...' : 'Save'}
        </Button>
        <Button onClick={onClose} variant='tonal' color='secondary' disabled={isPending}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default AddEditForm
