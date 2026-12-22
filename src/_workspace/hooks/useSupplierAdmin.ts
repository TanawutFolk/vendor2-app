import { useQuery } from '@tanstack/react-query'

import ApprovalQueueServices from '@/_workspace/services/_approval-queue/ApprovalQueueServices'
import { useSelectedUserGroup } from '@/libs/user-group/useSelectedUserGroup'
import { getUserData } from '@/utils/user-profile/userLoginProfile'

// Supplier List Admin = member of the security-center admin group (165 by default) with that group
// selected in the user-group picker. Admins see every request on the list pages and can reassign
// the current step to anyone. The selected group is in the query key, so switching group re-asks
// the API at once; staleTime 0 re-asks on every mount, so a removal from the group shows up at once.
const useSupplierAdmin = () => {
  const empCode = String(getUserData()?.EMPLOYEE_CODE || '').trim()
  const selectedUserGroup = useSelectedUserGroup()

  const { data } = useQuery({
    queryKey: ['SUPPLIER_LIST_ADMIN', empCode, selectedUserGroup],
    queryFn: async () => {
      const response = await ApprovalQueueServices.adminStatus({ EMPCODE: empCode })

      return Boolean(response.data?.Status && response.data?.ResultOnDb?.IS_ADMIN)
    },
    enabled: Boolean(empCode && selectedUserGroup),
    staleTime: 0
  })

  return data === true
}

export default useSupplierAdmin
