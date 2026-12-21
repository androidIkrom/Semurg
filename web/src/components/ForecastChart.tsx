import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { uz } from '../i18n/uz'
import { formatDecimal, formatNumber } from '../lib/format'

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, CanvasRenderer])

export interface ChartSeries {
  history: { month: string; value: number }[]
  forecast?: { month: string; value: number; lo: number; hi: number }[]
}

const INK = '#030b24'
const GOLD = '#2f9bff'
const TEXT = '#8fb3e0'
const LINE = '#1b3a75'

/** History line plus forecast line with its confidence band (lo..hi as a stacked area). */
export function ForecastChart({ data, height = 300 }: { data: ChartSeries; height?: number }) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!box.current) return
    const chart = echarts.init(box.current, undefined, { renderer: 'canvas' })
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(box.current)
    return () => {
      ro.disconnect()
      chart.dispose()
    }
  }, [])

  // Callers build the series inline; redraw only when its content changes.
  const key = JSON.stringify(data)
  useEffect(() => {
    if (!box.current) return
    const data = JSON.parse(key) as ChartSeries
    const chart = echarts.getInstanceByDom(box.current)
    if (!chart) return
    const fc = data.forecast ?? []
    const months = [...data.history.map((p) => p.month), ...fc.map((p) => p.month)]
    const pad = (n: number) => Array<null>(n).fill(null)
    const lastHist = data.history[data.history.length - 1]
    // The forecast line starts at the last fact so the two read as one series.
    const fcLine = [...pad(data.history.length - 1), lastHist?.value ?? null, ...fc.map((p) => p.value)]
    const lo = [...pad(data.history.length), ...fc.map((p) => p.lo)]
    const span = [...pad(data.history.length), ...fc.map((p) => Math.max(0, p.hi - p.lo))]
    chart.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: { fontFamily: 'Tutuq, IBM Plex Sans, sans-serif', color: TEXT, fontSize: 13 },
        grid: { left: 56, right: 16, top: 36, bottom: 32 },
        legend: { top: 0, left: 0, textStyle: { color: TEXT, fontSize: 13 }, data: [uz.forecast.history, uz.forecast.forecast, uz.forecast.band] },
        tooltip: { trigger: 'axis', backgroundColor: INK, borderColor: LINE, textStyle: { color: '#eaf4ff' }, valueFormatter: (v: unknown) => (typeof v === 'number' ? formatDecimal(v) : '–') },
        xAxis: { type: 'category', data: months, boundaryGap: false, axisLine: { lineStyle: { color: LINE } }, axisLabel: { color: TEXT, fontSize: 12 } },
        yAxis: { type: 'value', scale: true, splitLine: { lineStyle: { color: '#102552' } }, axisLabel: { color: TEXT, fontSize: 12, formatter: (v: number) => formatNumber(v) } },
        series: [
          { name: uz.forecast.history, type: 'line', data: [...data.history.map((p) => p.value), ...pad(fc.length)], symbol: 'none', lineStyle: { color: '#eaf4ff', width: 2 }, itemStyle: { color: '#eaf4ff' } },
          { name: 'lo', type: 'line', data: lo, stack: 'band', symbol: 'none', lineStyle: { opacity: 0 }, tooltip: { show: false } },
          { name: uz.forecast.band, type: 'line', data: span, stack: 'band', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: GOLD, opacity: 0.22 }, itemStyle: { color: GOLD }, tooltip: { show: false } },
          {
            name: uz.forecast.forecast,
            type: 'line',
            data: fcLine,
            symbol: 'circle',
            symbolSize: 6,
            lineStyle: { color: GOLD, width: 2.5, type: 'dashed' },
            itemStyle: { color: GOLD },
            markLine: lastHist ? { symbol: 'none', silent: true, lineStyle: { color: LINE, type: 'solid' }, label: { show: false }, data: [{ xAxis: lastHist.month }] } : undefined,
          },
        ],
      },
      true,
    )
  }, [key])

  return <div ref={box} style={{ height }} role="img" aria-label={`${uz.forecast.history} va ${uz.forecast.forecast}`} />
}
