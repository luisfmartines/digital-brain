import { Platform } from 'react-native'

const stepCount = 'HKQuantityTypeIdentifierStepCount'
const permission = { accessType: 'read', recordType: 'Steps' } as const

export type StepReading =
  | { status: 'ok'; count: number }
  | { status: 'unavailable' | 'permission' | 'no-data' }

export async function readHealthSteps(start: string, end: string, prompt: boolean): Promise<StepReading> {
  if (Platform.OS === 'android') {
    const health = await import('react-native-health-connect')
    if (await health.getSdkStatus() !== health.SdkAvailabilityStatus.SDK_AVAILABLE || !await health.initialize()) {
      return { status: 'unavailable' }
    }
    const permissions = prompt ? await health.requestPermission([permission]) : await health.getGrantedPermissions()
    if (!permissions.some((item) => item.recordType === permission.recordType && item.accessType === permission.accessType)) {
      return { status: 'permission' }
    }
    const reading = await health.aggregateRecord({ recordType: 'Steps', timeRangeFilter: { operator: 'between', startTime: start, endTime: end } })
    return { status: 'ok', count: reading.COUNT_TOTAL }
  }
  if (Platform.OS === 'ios') {
    const health = await import('@kingstinct/react-native-healthkit')
    if (!health.isHealthDataAvailable()) return { status: 'unavailable' }
    if (prompt && !await health.requestAuthorization({ toRead: [stepCount] })) return { status: 'permission' }
    const reading = await health.queryStatisticsForQuantity(stepCount, ['cumulativeSum'], {
      unit: 'count', filter: { date: { startDate: new Date(start), endDate: new Date(end) } },
    })
    return reading.sumQuantity ? { status: 'ok', count: reading.sumQuantity.quantity } : { status: 'no-data' }
  }
  return { status: 'unavailable' }
}
