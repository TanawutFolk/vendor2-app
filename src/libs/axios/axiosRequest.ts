import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios'

import { getSelectedUserGroup } from '@/libs/user-group/useSelectedUserGroup'

const axiosInstance = (() => {
  return axios.create({
    baseURL: `${import.meta.env.VITE_API_URL}`,
    headers: {
      'Content-Type': 'application/json'
    }
  })
})()

// Tell the API which user group is selected in the picker. The API turns on the Supplier List Admin
// view only when that group is the admin group AND the security center confirms the user is in it.
axiosInstance.interceptors.request.use(config => {
  const selectedUserGroup = getSelectedUserGroup()

  if (selectedUserGroup) config.headers.set('X-Vendor-User-Group', encodeURIComponent(selectedUserGroup))

  return config
})

async function AxiosRequest<T>(options: AxiosRequestConfig): Promise<AxiosResponse<T>> {
  const onSuccess = (response: AxiosResponse<T>) => {
    return response
  }

  const onError = (error: AxiosError) => {
    return Promise.reject(error)
  }

  return axiosInstance(options).then(onSuccess).catch(onError)
}

export default AxiosRequest
