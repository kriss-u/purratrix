import assert from 'node:assert/strict'
import test from 'node:test'
import { daysUntil, isTimeZone, localDate, localHour } from './time.ts'

test('only real IANA zones are accepted', () => {
  assert.equal(isTimeZone('Europe/London'), true)
  assert.equal(isTimeZone('UTC'), true)
  assert.equal(isTimeZone('Mars/Olympus_Mons'), false)
  assert.equal(isTimeZone(''), false)
  assert.equal(isTimeZone('x'.repeat(100)), false)
})

test('the same instant is a different day on each side of the date line', () => {
  const t = new Date('2027-03-01T11:30:00Z')
  assert.equal(localDate(t, 'Pacific/Auckland'), '2027-03-02')
  assert.equal(localDate(t, 'UTC'), '2027-03-01')
  assert.equal(localDate(t, 'Pacific/Honolulu'), '2027-03-01')
  assert.equal(localDate(new Date('2027-03-01T03:00:00Z'), 'America/Los_Angeles'), '2027-02-28')
})

test('local hours follow daylight saving time', () => {
  // London is UTC+0 in winter and UTC+1 in summer.
  assert.equal(localHour(new Date('2027-01-15T07:00:00Z'), 'Europe/London'), 7)
  assert.equal(localHour(new Date('2027-07-15T07:00:00Z'), 'Europe/London'), 8)
  // Midnight is 0, not 24.
  assert.equal(localHour(new Date('2027-01-15T00:00:00Z'), 'UTC'), 0)
  // The night the clocks go forward in New York: 06:59Z is 01:59 EST, 07:00Z is 03:00 EDT.
  assert.equal(localHour(new Date('2027-03-14T06:59:00Z'), 'America/New_York'), 1)
  assert.equal(localHour(new Date('2027-03-14T07:00:00Z'), 'America/New_York'), 3)
})

test('days between dates ignore clock changes, months and leap years', () => {
  assert.equal(daysUntil('2027-03-01', '2027-03-02'), 1)
  assert.equal(daysUntil('2027-03-13', '2027-03-15'), 2)
  assert.equal(daysUntil('2028-02-28', '2028-03-01'), 2)
  assert.equal(daysUntil('2027-12-31', '2028-01-01'), 1)
  assert.equal(daysUntil('2027-03-02', '2027-03-01'), -1)
  assert.equal(daysUntil('2027-03-02', '2027-03-02'), 0)
})
