import { Chip, Tooltip } from '@mui/material'

import useSupplierAdmin from '@/_workspace/hooks/useSupplierAdmin'

// On a list page, tells a Supplier List Admin that the list shows every request, not only their own.
export default function AdminViewChip() {
  const isAdmin = useSupplierAdmin()

  if (!isAdmin) return null

  return (
    <Tooltip title='Supplier List Admin: you see every request here. Only the person the step is assigned to can act on it.'>
      <Chip
        size='small'
        color='warning'
        variant='tonal'
        icon={<i className='tabler-shield-check' style={{ fontSize: 16 }} />}
        label='Admin view: all requests'
        sx={{ fontWeight: 600 }}
      />
    </Tooltip>
  )
}
