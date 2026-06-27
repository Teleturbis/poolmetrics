import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { PoolLog } from '../api';

interface TrendsChartProps {
  logs: PoolLog[];
  targetPh: number;
  targetChlorine: number;
  activeTheme: 'light' | 'dark';
}

export const TrendsChart: React.FC<TrendsChartProps> = ({ logs, targetPh, targetChlorine, activeTheme }) => {
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [showPh, setShowPh] = useState(true);
  const [showChlorine, setShowChlorine] = useState(true);
  const [showCya, setShowCya] = useState(true);
  const [chartWidth, setChartWidth] = useState(320); // Fallback width

  // Take the last 7 logs and reverse to show chronological order (left to right)
  const chartLogs = [...logs].slice(0, 7).reverse();

  if (chartLogs.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: activeTheme === 'dark' ? 'rgba(30, 41, 59, 0.4)' : '#F1F5F9' }]}>
        <Text style={[styles.emptyText, { color: activeTheme === 'dark' ? '#64748B' : '#94A3B8' }]}>
          Keine Messdaten für Diagramm vorhanden.
        </Text>
      </View>
    );
  }

  // Value mapping helpers
  const getPhPercent = (val: number) => {
    const min = 6.5;
    const max = 8.0;
    const clamped = Math.max(min, Math.min(max, val));
    return ((clamped - min) / (max - min)) * 100;
  };

  const getChlorinePercent = (val: number) => {
    const min = 0.0;
    const max = 2.5;
    const clamped = Math.max(min, Math.min(max, val));
    return ((clamped - min) / (max - min)) * 100;
  };

  const getCyaPercent = (val: number) => {
    const min = 0.0;
    const max = 100.0;
    const clamped = Math.max(min, Math.min(max, val));
    return ((clamped - min) / (max - min)) * 100;
  };

  const getCoordinates = (index: number, log: PoolLog, type: 'ph' | 'chlorine' | 'cya') => {
    const x = (index / (chartLogs.length - 1 || 1)) * (chartWidth - 50) + 25;
    let percent = 0;
    if (type === 'ph') percent = getPhPercent(log.ph);
    else if (type === 'chlorine') percent = getChlorinePercent(log.chlorine);
    else if (type === 'cya') percent = getCyaPercent(log.cya !== undefined ? log.cya : 0);
    
    // Y padding leaves 20px on top and bottom of the 180px wrapper
    const y = (percent / 100) * 110 + 20;
    return { x, y };
  };

  const selectedLog = chartLogs.find(l => l.id === selectedLogId);

  // Colors based on theme
  const chartWrapperBg = activeTheme === 'dark' ? 'rgba(30, 41, 59, 0.4)' : '#F1F5F9';
  const chartWrapperBorder = activeTheme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : '#E2E8F0';
  const labelColor = activeTheme === 'dark' ? '#94A3B8' : '#475569';
  const timelineLabelColor = activeTheme === 'dark' ? '#64748B' : '#94A3B8';
  const dotBorder = activeTheme === 'dark' ? '#1E293B' : '#FFFFFF';
  
  const pointValueBg = activeTheme === 'dark' ? '#1E293B' : '#E2E8F0';
  const pointValueColor = activeTheme === 'dark' ? '#FFF' : '#0F172A';

  const detailBg = activeTheme === 'dark' ? '#1E293B' : '#FFFFFF';
  const detailBorder = activeTheme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0';
  const textPrimary = activeTheme === 'dark' ? '#FFF' : '#0F172A';
  const textSecondary = activeTheme === 'dark' ? '#94A3B8' : '#475569';

  // Render lines connecting dots
  const renderConnectingLines = (type: 'ph' | 'chlorine' | 'cya', color: string) => {
    const lines = [];
    for (let i = 0; i < chartLogs.length - 1; i++) {
      const p1 = getCoordinates(i, chartLogs[i], type);
      const p2 = getCoordinates(i + 1, chartLogs[i + 1], type);
      
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      
      lines.push(
        <View
          key={`${type}-line-${i}`}
          style={{
            position: 'absolute',
            left: (p1.x + p2.x) / 2 - distance / 2,
            bottom: (p1.y + p2.y) / 2,
            width: distance,
            height: 2,
            backgroundColor: color,
            opacity: 0.6,
            transform: [{ rotate: `${-angle}rad` }],
          }}
        />
      );
    }
    return lines;
  };

  return (
    <View style={styles.container}>
      {/* Toggles */}
      <View style={styles.toggleRow}>
        <TouchableOpacity 
          style={[styles.toggleBtn, { borderColor: '#10B981' }, showPh && { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]} 
          onPress={() => setShowPh(!showPh)}
        >
          <Text style={[styles.toggleBtnText, { color: '#10B981' }]}>
            {showPh ? '● ' : '○ '}pH-Wert
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.toggleBtn, { borderColor: '#3B82F6' }, showChlorine && { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]} 
          onPress={() => setShowChlorine(!showChlorine)}
        >
          <Text style={[styles.toggleBtnText, { color: '#3B82F6' }]}>
            {showChlorine ? '● ' : '○ '}Chlor
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.toggleBtn, { borderColor: '#8B5CF6' }, showCya && { backgroundColor: 'rgba(139, 92, 246, 0.15)' }]} 
          onPress={() => setShowCya(!showCya)}
        >
          <Text style={[styles.toggleBtnText, { color: '#8B5CF6' }]}>
            {showCya ? '● ' : '○ '}CYA
          </Text>
        </TouchableOpacity>
      </View>

      {/* Unified Chart */}
      <View 
        style={[styles.chartWrapper, { backgroundColor: chartWrapperBg, borderColor: chartWrapperBorder }]}
        onLayout={(e) => {
          const { width } = e.nativeEvent.layout;
          if (width > 0) setChartWidth(width);
        }}
      >
        {/* pH Target Line */}
        {showPh && (
          <View style={[styles.targetLine, { bottom: (getPhPercent(targetPh) / 100) * 110 + 20, borderColor: '#10B981' }]} />
        )}
        
        {/* Chlorine Target Line */}
        {showChlorine && (
          <View style={[styles.targetLine, { bottom: (getChlorinePercent(targetChlorine) / 100) * 110 + 20, borderColor: '#3B82F6' }]} />
        )}

        {/* Lines */}
        {showPh && renderConnectingLines('ph', '#10B981')}
        {showChlorine && renderConnectingLines('chlorine', '#3B82F6')}
        {showCya && renderConnectingLines('cya', '#8B5CF6')}

        {/* Points & Labels */}
        <View style={styles.pointsArea} pointerEvents="box-none">
          {chartLogs.map((log, index) => {
            const isSelected = selectedLogId === log.id;
            
            return (
              <View key={log.id} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} pointerEvents="box-none">
                
                {/* pH Dot */}
                {showPh && (
                  <TouchableOpacity
                    style={[
                      styles.pointWrapper,
                      { 
                        left: getCoordinates(index, log, 'ph').x,
                        bottom: getCoordinates(index, log, 'ph').y
                      }
                    ]}
                    onPress={() => setSelectedLogId(isSelected ? null : log.id)}
                  >
                    <View 
                      style={[
                        styles.dot, 
                        { 
                          backgroundColor: '#10B981',
                          borderColor: isSelected ? (activeTheme === 'dark' ? '#FFF' : '#0F172A') : dotBorder
                        },
                        isSelected && styles.selectedDot
                      ]} 
                    />
                    <Text style={[styles.pointValue, { backgroundColor: pointValueBg, color: '#10B981' }]}>
                      {log.ph.toFixed(1)}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Chlorine Dot */}
                {showChlorine && (
                  <TouchableOpacity
                    style={[
                      styles.pointWrapper,
                      { 
                        left: getCoordinates(index, log, 'chlorine').x,
                        bottom: getCoordinates(index, log, 'chlorine').y
                      }
                    ]}
                    onPress={() => setSelectedLogId(isSelected ? null : log.id)}
                  >
                    <View 
                      style={[
                        styles.dot, 
                        { 
                          backgroundColor: '#3B82F6',
                          borderColor: isSelected ? (activeTheme === 'dark' ? '#FFF' : '#0F172A') : dotBorder
                        },
                        isSelected && styles.selectedDot
                      ]} 
                    />
                    <Text style={[styles.pointValue, { backgroundColor: pointValueBg, color: '#3B82F6' }]}>
                      {log.chlorine.toFixed(1)}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* CYA Dot */}
                {showCya && (
                  <TouchableOpacity
                    style={[
                      styles.pointWrapper,
                      { 
                        left: getCoordinates(index, log, 'cya').x,
                        bottom: getCoordinates(index, log, 'cya').y
                      }
                    ]}
                    onPress={() => setSelectedLogId(isSelected ? null : log.id)}
                  >
                    <View 
                      style={[
                        styles.dot, 
                        { 
                          backgroundColor: '#8B5CF6',
                          borderColor: isSelected ? (activeTheme === 'dark' ? '#FFF' : '#0F172A') : dotBorder
                        },
                        isSelected && styles.selectedDot
                      ]} 
                    />
                    <Text style={[styles.pointValue, { backgroundColor: pointValueBg, color: '#8B5CF6' }]}>
                      {log.cya !== undefined ? log.cya : 0}
                    </Text>
                  </TouchableOpacity>
                )}

              </View>
            );
          })}
        </View>
      </View>

      {/* Selected Point Detail */}
      {selectedLog && (
        <View style={[styles.detailCard, { backgroundColor: detailBg, borderColor: detailBorder }]}>
          <Text style={[styles.detailTitle, { color: activeTheme === 'dark' ? '#3B82F6' : '#2563EB' }]}>
            Messung vom {new Date(selectedLog.timestamp).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} Uhr
          </Text>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: textSecondary }]}>pH-Wert:</Text>
            <Text style={[styles.detailVal, { color: textPrimary }]}>{selectedLog.ph.toFixed(2)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: textSecondary }]}>Chlor:</Text>
            <Text style={[styles.detailVal, { color: textPrimary }]}>{selectedLog.chlorine.toFixed(2)} mg/l</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: textSecondary }]}>Cyanursäure:</Text>
            <Text style={[styles.detailVal, { color: textPrimary }]}>{selectedLog.cya !== undefined ? `${selectedLog.cya} ppm` : '0 ppm'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: textSecondary }]}>Temperatur:</Text>
            <Text style={[styles.detailVal, { color: textPrimary }]}>{selectedLog.temperature !== null ? `${selectedLog.temperature.toFixed(1)} °C` : 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: textSecondary }]}>Zustand:</Text>
            <Text style={[styles.detailVal, { color: textPrimary }]}>{selectedLog.cloudy ? 'Trüb ⚠️' : 'Klar ✅'}</Text>
          </View>
          {selectedLog.notes && (
            <View style={[styles.detailNotesWrapper, { borderColor: activeTheme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0' }]}>
              <Text style={[styles.detailLabel, { color: textSecondary }]}>Notiz:</Text>
              <Text style={[styles.detailNotes, { color: activeTheme === 'dark' ? '#E2E8F0' : '#334155' }]}>{selectedLog.notes}</Text>
            </View>
          )}
        </View>
      )}

      {/* X Axis Timeline Labels */}
      <View style={styles.xAxisTimeline}>
        {chartLogs.map((log) => (
          <Text key={log.id} style={[styles.xLabel, { color: timelineLabelColor }]}>
            {new Date(log.timestamp).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
          </Text>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  toggleBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
    backgroundColor: 'transparent',
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  chartWrapper: {
    height: 180,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 8,
  },
  targetLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    borderStyle: 'dashed',
    borderWidth: 0.5,
  },
  pointsArea: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  },
  pointWrapper: {
    position: 'absolute',
    alignItems: 'center',
    width: 40,
    transform: [{ translateX: -20 }, { translateY: -5 }], // Centered horizontal (40/2) and dot offset
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  selectedDot: {
    transform: [{ scale: 1.4 }],
    borderWidth: 2,
  },
  pointValue: {
    fontSize: 9,
    fontWeight: 'bold',
    marginTop: 2,
    paddingHorizontal: 3,
    paddingVertical: 0.5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  xAxisTimeline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginTop: 8,
  },
  xLabel: {
    fontSize: 10,
  },
  emptyContainer: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
  },
  emptyText: {
    fontSize: 14,
  },
  detailCard: {
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
  },
  detailTitle: {
    fontWeight: 'bold',
    fontSize: 13,
    marginBottom: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  detailLabel: {
    fontSize: 12,
  },
  detailVal: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailNotesWrapper: {
    marginTop: 6,
    borderTopWidth: 0.5,
    paddingTop: 6,
  },
  detailNotes: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2,
  },
});
