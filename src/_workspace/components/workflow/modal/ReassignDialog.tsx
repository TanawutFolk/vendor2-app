import { useEffect, useMemo, useRef, useState } from 'react'
import { useDebounce } from 'react-use'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Typography } from '@mui/material'
import Transition from '@components/TransitionDialog'
import ConfirmModal from '@components/ConfirmModal'
import DialogCloseButton from '@components/dialogs/DialogCloseButton'
import CustomTextField from '@components/mui/TextField'
import SelectCustom from '@components/react-select/SelectCustom'
import { ToastMessageError, ToastMessageSuccess } from '@components/ToastMessage'
import AssigneesServices from '@/_workspace/services/_task-manager/AssigneesServices'
import type { AssigneeRowI } from '@/_workspace/services/_task-manager/AssigneesServices'
import ApprovalQueueServices from '@/_workspace/services/_approval-queue/ApprovalQueueServices'
import RegisterRequestServices from '@/_workspace/services/_register-request/RegisterRequestServices'
import { ASSIGNEE_GROUP_LABEL_MAP } from '@/_workspace/utils/requestWorkflow'
import { useMutation } from '@tanstack/react-query'

type SelectOption = { value: string; label: string }

interface ReassignDialogProps {
  open: boolean
  requestId: number | null
  groupCode?: string
  currentEmpCode?: string
  updateBy?: string
  // Supplier List Admin: reassign the current step (any step type below) to any employee.
  isAdmin?: boolean
  currentStepName?: string
  currentStepActorType?: string
  currentHolderEmpCode?: string
  onClose: () => void
  onSuccess: () => void
}

type ServiceError = {
  response?: {
    data?: {
      Message?: string
    }
  }
  message?: string
}

const getErrorMessage = (error: unknown, fallback: string) => {
  const normalizedError = error as ServiceError
  return normalizedError?.response?.data?.Message || normalizedError?.message || fallback
}

type ReassignPayload = {
  REQUEST_REGISTER_VENDOR_ID: number
  SCOPE: string
  GROUP_CODE?: string
  TO_EMPCODE: string
  REASON: string
  UPDATE_BY: string
}

const reassignRequest = async (payload: ReassignPayload) => {
  const response = await ApprovalQueueServices.reassign(payload)

  if (!response.data?.Status) {
    throw new Error(response.data?.Message || 'Failed to reassign')
  }

  return response.data
}

// Step types an admin may reassign: PO PIC steps (moves the request's PO PIC) and approver / Account steps.
const ADMIN_REASSIGNABLE_ACTOR_TYPES = ['PIC', 'APPROVER', 'ACCOUNT']

type EmployeeLookup = { empcode: string; name: string; email: string }

export default function ReassignDialog({
  open,
  requestId,
  groupCode,
  currentEmpCode,
  updateBy,
  isAdmin = false,
  currentStepName,
  currentStepActorType,
  currentHolderEmpCode,
  onClose,
  onSuccess
}: ReassignDialogProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmModal, setConfirmModal] = useState(false)
  const [assignees, setAssignees] = useState<AssigneeRowI[]>([])
  const [toEmpcode, setToEmpcode] = useState<SelectOption | null>(null)
  const [reason, setReason] = useState('')
  const [adminEmpCode, setAdminEmpCode] = useState('')
  const [adminTarget, setAdminTarget] = useState<EmployeeLookup | null>(null)
  const [adminLookupMessage, setAdminLookupMessage] = useState('')
  const adminLookupSeq = useRef(0)
  const adminStepAllowed = ADMIN_REASSIGNABLE_ACTOR_TYPES.includes(String(currentStepActorType || '').trim().toUpperCase())
  const reassignMutation = useMutation({
    mutationFn: reassignRequest,
    onSuccess: data => {
      ToastMessageSuccess({ message: data.Message || 'Reassigned successfully' })
      setConfirmModal(false)
      onSuccess()
      onClose()
    },
    onError: (error: unknown) => {
      ToastMessageError({ message: getErrorMessage(error, 'Failed to reassign') })
    }
  })
  const saving = reassignMutation.isPending

  useEffect(() => {
    if (!open) {
      setError(null)
      setConfirmModal(false)
      setAssignees([])
      setToEmpcode(null)
      setReason('')
      setAdminEmpCode('')
      setAdminTarget(null)
      setAdminLookupMessage('')
      return
    }

    // Admin types any employee code, so the group list is not needed.
    if (isAdmin) return

    if (!groupCode) {
      setError('This request does not have a PO PIC group code yet.')
      return
    }

    let isMounted = true
    setLoading(true)
    setError(null)

    AssigneesServices.searchAll({ GROUP_CODE: groupCode, IN_USE: '1' })
      .then(rows => {
        if (!isMounted) return
        const availableRows = Array.from(
          new Map(
            rows.filter(row => row.empcode && row.empcode !== currentEmpCode).map(row => [row.empcode, row])
          ).values()
        )
        setAssignees(availableRows)
        if (availableRows.length === 0) {
          setError('No active assignee found in this group.')
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setError(getErrorMessage(err, 'Failed to load assignees'))
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [open, groupCode, currentEmpCode, isAdmin])

  // Admin: look the typed employee code up in the person directory (same lookup as Action Required).
  useDebounce(
    () => {
      const empcode = adminEmpCode.trim().toUpperCase()
      const seq = ++adminLookupSeq.current

      setAdminTarget(null)
      setAdminLookupMessage('')
      if (!open || !isAdmin || !empcode) return

      RegisterRequestServices.resolveEmployeeProfile({ EMPCODE: empcode })
        .then(response => {
          if (seq !== adminLookupSeq.current) return
          const profile = response.data?.ResultOnDb
          if (!response.data?.Status || !profile?.email) {
            setAdminLookupMessage(response.data?.Message || `Employee code not found: ${empcode}`)
            return
          }
          if (empcode === String(currentHolderEmpCode || '').trim().toUpperCase()) {
            setAdminLookupMessage('This employee already holds the step')
            return
          }
          setAdminTarget({ empcode, name: profile.name || '', email: profile.email })
        })
        .catch((err: unknown) => {
          if (seq === adminLookupSeq.current) setAdminLookupMessage(getErrorMessage(err, 'Failed to find the employee'))
        })
    },
    450,
    [adminEmpCode, open, isAdmin]
  )

  const groupLabel = useMemo(() => ASSIGNEE_GROUP_LABEL_MAP[groupCode || ''] || groupCode || '-', [groupCode])

  const assigneeOptions = useMemo<SelectOption[]>(
    () =>
      assignees.map(item => ({
        value: item.empcode || '',
        label: `${item.empcode || ''} - ${item.empName || ''}`
      })),
    [assignees]
  )

  const targetEmpCode = isAdmin ? adminTarget?.empcode || '' : toEmpcode?.value || ''
  const canSubmit = Boolean(requestId && targetEmpCode && reason.trim() && (!isAdmin || adminStepAllowed))

  const handleOpenConfirm = () => {
    if (!canSubmit) return
    setConfirmModal(true)
  }

  const handleSubmit = () => {
    if (!canSubmit) return

    setError(null)
    reassignMutation.mutate({
      REQUEST_REGISTER_VENDOR_ID: requestId as number,
      SCOPE: isAdmin ? 'CURRENT_STEP' : 'REQUEST_PIC',
      GROUP_CODE: groupCode || undefined,
      TO_EMPCODE: targetEmpCode,
      REASON: reason.trim(),
      UPDATE_BY: updateBy || 'SYSTEM'
    })
  }

  return (
    <Dialog
      open={open}
      maxWidth='xs'
      fullWidth
     TransitionComponent={Transition}
      keepMounted
      onClose={(_event, reason) => {
        if (reason !== 'backdropClick') onClose()
      }}
      sx={{
        '& .MuiDialog-paper': { overflow: 'visible' },
        '& .MuiDialog-container': { justifyContent: 'center', alignItems: 'flex-start' }
      }}
      PaperProps={{ sx: { top: 30, m: 0 } }}
    >
      <DialogTitle>
        <Typography variant='h5'>{isAdmin ? 'Reassign Current Step' : 'Reassign PO PIC'}</Typography>
        <DialogCloseButton onClick={onClose} disableRipple>
          <i className='tabler-x' />
        </DialogCloseButton>
      </DialogTitle>
      <DialogContent>
        {isAdmin ? (
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Alert severity={adminStepAllowed ? 'info' : 'warning'}>
                {adminStepAllowed
                  ? 'Supplier List Admin: you can hand this step to any employee, in or out of its group. They need the menu for this step to see it.'
                  : 'This step cannot be reassigned here. Only PO PIC, approver and Account steps can (GPR C approvers are set in the GPR C flow).'}
              </Alert>
            </Grid>
            <Grid item xs={12} sm={6}>
              <CustomTextField fullWidth label='Current Step' value={currentStepName || '-'} InputProps={{ readOnly: true }} disabled />
            </Grid>
            <Grid item xs={12} sm={6}>
              <CustomTextField
                fullWidth
                label='Current Holder'
                value={currentHolderEmpCode || '-'}
                InputProps={{ readOnly: true }}
                disabled
              />
            </Grid>
            <Grid item xs={12}>
              <CustomTextField
                fullWidth
                label='Assign To (Employee Code)'
                placeholder='S00000'
                value={adminEmpCode}
                onChange={e => setAdminEmpCode(e.target.value)}
                disabled={!adminStepAllowed}
                error={Boolean(adminLookupMessage)}
                helperText={
                  adminLookupMessage || (adminTarget ? `${adminTarget.name || adminTarget.empcode} · ${adminTarget.email}` : ' ')
                }
              />
            </Grid>
            <Grid item xs={12}>
              <CustomTextField
                fullWidth
                multiline
                rows={3}
                label='Reason'
                placeholder='Explain why this step is being reassigned'
                value={reason}
                onChange={e => setReason(e.target.value)}
              />
            </Grid>
            {error && (
              <Grid item xs={12}>
                <Alert severity='error'>{error}</Alert>
              </Grid>
            )}
          </Grid>
        ) : (
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <CustomTextField
              fullWidth
              label='PO PIC Group'
              value={groupLabel}
              InputProps={{ readOnly: true }}
              disabled
            />
          </Grid>

          <Grid item xs={12}>
            <CustomTextField
              fullWidth
              label='Current PO PIC'
              value={currentEmpCode || '-'}
              InputProps={{ readOnly: true }}
              disabled
            />
          </Grid>

          <Grid item xs={12}>
            <SelectCustom
              label='Assign To'
              placeholder='Select assignee...'
              isClearable
              options={assigneeOptions}
              value={toEmpcode}
              onChange={value => setToEmpcode(value as SelectOption | null)}
              isDisabled={loading || assignees.length === 0}
              classNamePrefix='select'
            />
          </Grid>

          <Grid item xs={12}>
            <CustomTextField
              fullWidth
              multiline
              rows={3}
              label='Reason'
              placeholder='Explain why this request PO PIC is being reassigned'
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
          </Grid>

          {error && (
            <Grid item xs={12}>
              <Alert severity='error'>{error}</Alert>
            </Grid>
          )}
        </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <Button
          variant='contained'
          color='success'
          onClick={handleOpenConfirm}
          disabled={(!isAdmin && loading) || saving || !canSubmit}
        >
          Confirm Reassign
        </Button>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={saving}>
          Close
        </Button>
      </DialogActions>

      <ConfirmModal
        show={confirmModal}
        onConfirmClick={handleSubmit}
        onCloseClick={() => setConfirmModal(false)}
        isLoading={saving}
        isDelete={false}
      />
    </Dialog>
  )
}
