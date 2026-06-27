import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  TextInput, 
  Switch, 
  ActivityIndicator, 
  Alert,
  Platform,
  StatusBar,
  useColorScheme
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Updates from 'expo-updates';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, PoolSettings, PoolLog, Chemical, ChemicalDose, Recommendation } from './src/api';
import { TrendsChart } from './src/components/TrendsChart';

type Tab = 'dashboard' | 'logs' | 'inventory' | 'history' | 'settings';

function MainApp() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  
  const insets = useSafeAreaInsets();

  // Theme & Onboarding States
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<'system' | 'dark' | 'light'>('system');
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [onboardingVolume, setOnboardingVolume] = useState('25.0');

  // App Update States
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  
  // Data State
  const [settings, setSettings] = useState<PoolSettings | null>(null);
  const [logs, setLogs] = useState<PoolLog[]>([]);
  const [inventory, setInventory] = useState<Chemical[]>([]);
  const [doses, setDoses] = useState<ChemicalDose[]>([]);
  const [latestRecommendations, setLatestRecommendations] = useState<Recommendation[]>([]);
  
  // UI / Form States
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New Log Form State
  const [logPh, setLogPh] = useState('7.2');
  const [logChlorine, setLogChlorine] = useState('1.0');
  const [logCya, setLogCya] = useState('20');
  const [logTemp, setLogTemp] = useState('24.0');
  const [logCloudy, setLogCloudy] = useState(false);
  const [logNotes, setLogNotes] = useState('');

  // Settings Form State
  const [setVolume, setSetVolume] = useState('25.0');
  const [setTargetPh, setSetTargetPh] = useState('7.2');
  const [setTargetChlorine, setSetTargetChlorine] = useState('1.0');

  // Refill Stock Modal State
  const [refillChemId, setRefillChemId] = useState<string | null>(null);
  const [refillQuantity, setRefillQuantity] = useState('');

  // Add Chemical Form State
  const [showAddChem, setShowAddChem] = useState(false);
  const [newChemName, setNewChemName] = useState('');
  const [newChemType, setNewChemType] = useState<'PH_MINUS' | 'PH_PLUS' | 'CHLORINE' | 'FLOCCULANT' | 'ALGAECIDE' | 'OTHER'>('PH_MINUS');
  const [newChemStock, setNewChemStock] = useState('3000');
  const [newChemCapacity, setNewChemCapacity] = useState('3000');
  const [newChemUnit, setNewChemUnit] = useState('g');
  const [newChemDose, setNewChemDose] = useState('10.0');

  // Resolve theme
  const activeTheme: 'light' | 'dark' = (themeMode === 'system' ? (systemColorScheme === 'light' ? 'light' : 'dark') : (themeMode === 'light' ? 'light' : 'dark'));

  // Theme colors
  const colors = {
    bg: activeTheme === 'dark' ? '#0F172A' : '#F8FAFC',
    cardBg: activeTheme === 'dark' ? 'rgba(30, 41, 59, 0.7)' : '#FFFFFF',
    cardBorder: activeTheme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    textPrimary: activeTheme === 'dark' ? '#FFFFFF' : '#0F172A',
    textSecondary: activeTheme === 'dark' ? '#94A3B8' : '#475569',
    accent: activeTheme === 'dark' ? '#3B82F6' : '#2563EB',
    accentLight: activeTheme === 'dark' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(37, 99, 235, 0.1)',
    inputBg: activeTheme === 'dark' ? '#0F172A' : '#F1F5F9',
    inputBorder: activeTheme === 'dark' ? 'rgba(255, 255, 255, 0.1)' : '#CBD5E1',
    headerBg: activeTheme === 'dark' ? '#0F172A' : '#FFFFFF',
    footerBg: activeTheme === 'dark' ? '#0F172A' : '#FFFFFF',
    divider: activeTheme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : '#E2E8F0',
    allGoodBg: activeTheme === 'dark' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(16, 185, 129, 0.08)',
    allGoodBorder: activeTheme === 'dark' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.15)',
    statusOk: activeTheme === 'dark' ? '#10B981' : '#059669',
    statusWarning: activeTheme === 'dark' ? '#F59E0B' : '#D97706',
    statusDanger: activeTheme === 'dark' ? '#EF4444' : '#DC2626',
    onboardingBg: activeTheme === 'dark' ? '#0F172A' : '#FFFFFF',
  };

  // Initialization: check onboarding and load theme/settings
  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Load theme mode
        const savedTheme = await AsyncStorage.getItem('@poolmetrics_theme');
        if (savedTheme) {
          setThemeMode(savedTheme as any);
        }

        // Check onboarding completion
        const onboardingCompleted = await AsyncStorage.getItem('@poolmetrics_onboarding_completed');
        if (!onboardingCompleted) {
          setShowOnboarding(true);
          setIsLoading(false);
        } else {
          setShowOnboarding(false);
          await fetchData(true);
          checkForUpdates(false); // Check for updates silently on startup
        }
      } catch (e) {
        console.error('Error during app initialization:', e);
        setShowOnboarding(false);
        await fetchData(true);
      }
    };

    initializeApp();
  }, []);

  // Fetch data
  const fetchData = async (showLoader = true) => {
    if (showLoader) setIsLoading(true);
    setError(null);
    try {
      const [fetchedSettings, fetchedLogs, fetchedInventory, fetchedDoses, fetchedRecs] = await Promise.all([
        api.getSettings(),
        api.getLogs(),
        api.getInventory(),
        api.getDoses(),
        api.getLatestRecommendations()
      ]);

      setSettings(fetchedSettings);
      setLogs(fetchedLogs);
      setInventory(fetchedInventory);
      setDoses(fetchedDoses);
      setLatestRecommendations(fetchedRecs.recommendations);

      // Prepopulate form states
      setSetVolume(fetchedSettings.volumeM3.toString());
      setSetTargetPh(fetchedSettings.targetPh.toString());
      setSetTargetChlorine(fetchedSettings.targetChlorine.toString());
      
      if (fetchedLogs.length > 0) {
        setLogPh(fetchedLogs[0].ph.toString());
        setLogChlorine(fetchedLogs[0].chlorine.toString());
        setLogTemp(fetchedLogs[0].temperature ? fetchedLogs[0].temperature.toString() : '24.0');
        setLogCya(fetchedLogs[0].cya !== undefined ? fetchedLogs[0].cya.toString() : '20');
      }
    } catch (err: any) {
      console.error(err);
      setError('Fehler beim Laden der lokalen Daten.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchData(false);
    setIsRefreshing(false);
  };

  // Onboarding completion
  const handleCompleteOnboarding = async () => {
    const vol = parseFloat(onboardingVolume);
    if (isNaN(vol) || vol <= 0) {
      showAlert('Fehler', 'Bitte gib ein gültiges Poolvolumen in m³ an.');
      return;
    }

    try {
      setIsLoading(true);
      
      // Update volume settings
      await api.updateSettings({
        volumeM3: vol,
        targetPh: 7.2,
        targetChlorine: 1.0,
      });

      // Save onboarding flag
      await AsyncStorage.setItem('@poolmetrics_onboarding_completed', 'true');
      setShowOnboarding(false);
      
      // Fetch fresh data
      await fetchData(true);
    } catch (e) {
      showAlert('Fehler', 'Onboarding-Einstellungen konnten nicht gespeichert werden.');
      setIsLoading(false);
    }
  };

  // Check for app updates
  const checkForUpdates = async (manual = false) => {
    if (__DEV__) {
      if (manual) {
        showAlert('Info', 'Im Entwicklungsmodus sind keine EAS-Updates verfügbar.');
      }
      return;
    }
    
    if (Platform.OS === 'web') {
      if (manual) {
        showAlert('Info', 'Updates werden im Webbrowser nicht unterstützt.');
      }
      return;
    }

    try {
      if (manual) setIsCheckingUpdate(true);
      
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        await Updates.fetchUpdateAsync();
        setIsUpdateAvailable(true);
        if (manual) {
          Alert.alert(
            'Update geladen', 
            'Ein neues Update wurde heruntergeladen. Möchtest du die App jetzt neu starten, um es zu aktivieren?',
            [
              { text: 'Später', style: 'cancel' },
              { text: 'Jetzt neu starten', onPress: async () => {
                try {
                  await Updates.reloadAsync();
                } catch (err) {
                  showAlert('Fehler', 'Neustart der App fehlgeschlagen.');
                }
              }}
            ]
          );
        }
      } else {
        if (manual) {
          showAlert('Info', 'Die App ist auf dem neuesten Stand.');
        }
      }
    } catch (e) {
      console.error('Fehler beim Suchen nach Updates:', e);
      if (manual) {
        showAlert('Fehler', 'Suchen nach Updates fehlgeschlagen. Versuche es später erneut.');
      }
    } finally {
      if (manual) setIsCheckingUpdate(false);
    }
  };

  const handleCheckForUpdatesManual = async () => {
    if (isUpdateAvailable) {
      try {
        await Updates.reloadAsync();
      } catch (err) {
        showAlert('Fehler', 'Neustart der App fehlgeschlagen.');
      }
    } else {
      await checkForUpdates(true);
    }
  };

  // Submit new pool measurement log
  const handleAddLog = async () => {
    try {
      setIsRefreshing(true);
      const res = await api.addLog({
        ph: parseFloat(logPh),
        chlorine: parseFloat(logChlorine),
        cya: parseFloat(logCya),
        temperature: logTemp ? parseFloat(logTemp) : null,
        cloudy: logCloudy,
        notes: logNotes || null
      });

      setLogNotes('');
      setLogCloudy(false);
      
      setLogs(prev => [res.log, ...prev]);
      setLatestRecommendations(res.recommendations);
      
      const [fetchedInv, fetchedDoses] = await Promise.all([
        api.getInventory(),
        api.getDoses()
      ]);
      setInventory(fetchedInv);
      setDoses(fetchedDoses);

      setActiveTab('dashboard');
      showAlert('Erfolg', 'Messung erfolgreich gespeichert!');
    } catch (err: any) {
      showAlert('Fehler', 'Messung konnte nicht gespeichert werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Log chemical dose
  const handleApplyDose = async (recommendation: Recommendation) => {
    if (!recommendation.chemicalId) {
      showAlert('Fehler', 'Keine passende Chemikalie im Lager gefunden.');
      return;
    }
    
    try {
      setIsRefreshing(true);
      await api.logDose(
        recommendation.chemicalId,
        recommendation.amountNeeded,
        `Automatische Dosierung basierend auf der Messung`
      );

      showAlert('Erfolg', `${recommendation.amountNeeded}${recommendation.unit} von ${recommendation.chemicalName} hinzugefügt und vom Lager abgezogen.`);
      await fetchData(false);
    } catch (err) {
      showAlert('Fehler', 'Dosierung konnte nicht geloggt werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Refill chemical stock
  const handleRefillStock = async () => {
    if (!refillChemId) return;
    const qty = parseFloat(refillQuantity);
    if (isNaN(qty) || qty <= 0) {
      showAlert('Fehler', 'Bitte gib eine gültige Menge ein.');
      return;
    }

    const chem = inventory.find(c => c.id === refillChemId);
    if (!chem) return;

    try {
      setIsRefreshing(true);
      const updatedStock = chem.currentStock + qty;
      await api.updateChemical(refillChemId, {
        name: chem.name,
        type: chem.type,
        currentStock: Math.min(chem.capacity, updatedStock),
        unit: chem.unit,
        capacity: chem.capacity,
        dosePerM3: chem.dosePerM3
      });

      setRefillChemId(null);
      setRefillQuantity('');
      showAlert('Erfolg', 'Bestand erfolgreich aufgefüllt!');
      await fetchData(false);
    } catch (err) {
      showAlert('Fehler', 'Bestand konnte nicht aktualisiert werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Add custom chemical
  const handleAddChemical = async () => {
    if (!newChemName) {
      showAlert('Fehler', 'Bitte gib einen Namen ein.');
      return;
    }

    try {
      setIsRefreshing(true);
      await api.addChemical({
        name: newChemName,
        type: newChemType,
        currentStock: parseFloat(newChemStock),
        unit: newChemUnit,
        capacity: parseFloat(newChemCapacity),
        dosePerM3: parseFloat(newChemDose)
      });

      setShowAddChem(false);
      setNewChemName('');
      showAlert('Erfolg', 'Chemikalie erfolgreich registriert!');
      await fetchData(false);
    } catch (err) {
      showAlert('Fehler', 'Chemikalie konnte nicht angelegt werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Delete chemical
  const handleDeleteChemical = async (id: string, name: string) => {
    const performDelete = async () => {
      try {
        setIsRefreshing(true);
        await api.deleteChemical(id);
        showAlert('Erfolg', 'Chemikalie gelöscht.');
        await fetchData(false);
      } catch (err) {
        showAlert('Fehler', 'Löschen fehlgeschlagen.');
      } finally {
        setIsRefreshing(false);
      }
    };

    if (Platform.OS === 'web') {
      if (confirm(`Möchtest du "${name}" wirklich löschen?`)) {
        performDelete();
      }
    } else {
      Alert.alert(
        'Löschen bestätigen',
        `Möchtest du "${name}" wirklich löschen?`,
        [
          { text: 'Abbrechen', style: 'cancel' },
          { text: 'Löschen', style: 'destructive', onPress: performDelete }
        ]
      );
    }
  };

  // Save Settings
  const handleSaveSettings = async () => {
    try {
      setIsRefreshing(true);
      await api.updateSettings({
        volumeM3: parseFloat(setVolume),
        targetPh: parseFloat(setTargetPh),
        targetChlorine: parseFloat(setTargetChlorine)
      });
      showAlert('Erfolg', 'Pool-Einstellungen erfolgreich gespeichert!');
      await fetchData(false);
    } catch (err) {
      showAlert('Fehler', 'Einstellungen konnten nicht gespeichert werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Change App Theme
  const handleThemeChange = async (mode: 'system' | 'dark' | 'light') => {
    try {
      setThemeMode(mode);
      await AsyncStorage.setItem('@poolmetrics_theme', mode);
    } catch (e) {
      console.error('Failed to save theme mode:', e);
    }
  };

  // Export Backups
  const handleExport = async () => {
    try {
      setIsRefreshing(true);
      const dataStr = await api.exportData();
      
      if (Platform.OS === 'web') {
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `poolmetrics_backup_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showAlert('Erfolg', 'Backup-Datei heruntergeladen.');
      } else {
        const fileUri = `${(FileSystem as any).documentDirectory}poolmetrics_backup.json`;
        await (FileSystem as any).writeAsStringAsync(fileUri, dataStr, { encoding: (FileSystem as any).EncodingType.UTF8 });
        
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/json',
            dialogTitle: 'PoolMetrics Backup exportieren',
            UTI: 'public.json'
          });
        } else {
          showAlert('Fehler', 'Teilen-Funktion ist auf diesem Gerät nicht verfügbar.');
        }
      }
    } catch (err) {
      console.error(err);
      showAlert('Fehler', 'Backup konnte nicht exportiert werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Import Backups
  const handleImport = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      let jsonContent = '';

      setIsRefreshing(true);
      if (Platform.OS === 'web') {
        const file = (asset as any).file as File;
        if (file) {
          jsonContent = await file.text();
        } else if (asset.uri) {
          const response = await fetch(asset.uri);
          jsonContent = await response.text();
        }
      } else {
        jsonContent = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.UTF8
        });
      }

      if (!jsonContent) {
        throw new Error('Datei konnte nicht gelesen werden.');
      }

      await api.importData(jsonContent);
      showAlert('Erfolg', 'Backup erfolgreich importiert!');
      await fetchData(false);
    } catch (err: any) {
      console.error(err);
      showAlert('Fehler', `Backup konnte nicht importiert werden: ${err.message}`);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Reset App Data
  const handleResetData = async () => {
    const performReset = async () => {
      try {
        setIsRefreshing(true);
        await api.clearAllData();
        
        // Reset local states to default
        setSettings(null);
        setLogs([]);
        setInventory([]);
        setDoses([]);
        setLatestRecommendations([]);
        
        // Reset forms
        setLogPh('7.2');
        setLogChlorine('1.0');
        setLogCya('20');
        setLogTemp('24.0');
        setLogCloudy(false);
        setLogNotes('');
        
        setOnboardingStep(1);
        setOnboardingVolume('25.0');
        
        showAlert('Erfolg', 'Alle Daten wurden gelöscht und die App zurückgesetzt.');
        setShowOnboarding(true); // show onboarding overlay again
      } catch (err) {
        showAlert('Fehler', 'Zurücksetzen fehlgeschlagen.');
      } finally {
        setIsRefreshing(false);
      }
    };

    if (Platform.OS === 'web') {
      if (confirm('WARNUNG: Möchtest du wirklich alle Daten löschen? Dies setzt die App komplett zurück und löscht alle Messungen, den Lagerbestand und die Einstellungen. Diese Aktion kann nicht rückgängig gemacht werden!')) {
        performReset();
      }
    } else {
      Alert.alert(
        '⚠️ App zurücksetzen?',
        'Dies löscht unwiderruflich alle deine Messungen, den Lagerbestand und die Einstellungen. Möchtest du fortfahren?',
        [
          { text: 'Abbrechen', style: 'cancel' },
          { text: 'Ja, alles löschen', style: 'destructive', onPress: performReset }
        ]
      );
    }
  };

  // Alerts
  const showAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Status colors
  const getPhStatusColor = (ph: number, target: number) => {
    const diff = Math.abs(ph - target);
    if (diff <= 0.1) return colors.statusOk;
    if (diff <= 0.3) return colors.statusWarning;
    return colors.statusDanger;
  };

  const getChlorineStatusColor = (cl: number, target: number) => {
    const diff = Math.abs(cl - target);
    if (diff <= 0.2) return colors.statusOk;
    if (diff <= 0.5) return colors.statusWarning;
    return colors.statusDanger;
  };

  const getCyaStatusColor = (cya: number) => {
    if (cya >= 10 && cya <= 30) return colors.statusOk;
    if (cya > 30 && cya <= 50) return colors.statusWarning;
    if (cya > 50) return colors.statusDanger;
    return colors.textSecondary; // 0-10 is gray/blue (low stabilization)
  };

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>PoolMetrics wird geladen...</Text>
      </View>
    );
  }

  // --- ONBOARDING UI ---
  if (showOnboarding) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.onboardingBg }]}>
        <StatusBar barStyle={activeTheme === 'dark' ? 'light-content' : 'dark-content'} />
        <View style={styles.onboardingWrapper}>
          
          {/* Step indicator */}
          <View style={styles.onboardingProgress}>
            <View style={[styles.onboardingDot, onboardingStep >= 1 && styles.onboardingDotActive]} />
            <View style={[styles.onboardingDot, onboardingStep >= 2 && styles.onboardingDotActive]} />
            <View style={[styles.onboardingDot, onboardingStep >= 3 && styles.onboardingDotActive]} />
          </View>

          {/* STEP 1: WELCOME */}
          {onboardingStep === 1 && (
            <View style={styles.onboardingCard}>
              <View style={styles.onboardingIconContainer}>
                <Ionicons name="water" size={60} color="#3B82F6" />
              </View>
              <Text style={[styles.onboardingTitle, { color: colors.textPrimary }]}>Willkommen bei PoolMetrics</Text>
              <Text style={[styles.onboardingDesc, { color: colors.textSecondary }]}>
                Deine smarte und serverlose App für gesundes Poolwasser. Wir helfen dir, pH- und Chlorwerte genau zu überwachen und berechnen präzise den Chemiebedarf.
              </Text>
              <TouchableOpacity style={styles.onboardingBtn} onPress={() => setOnboardingStep(2)}>
                <Text style={styles.onboardingBtnText}>Weiter <Ionicons name="arrow-forward" size={16} /></Text>
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 2: SET VOLUME */}
          {onboardingStep === 2 && (
            <View style={styles.onboardingCard}>
              <View style={styles.onboardingIconContainer}>
                <Ionicons name="analytics" size={60} color="#3B82F6" />
              </View>
              <Text style={[styles.onboardingTitle, { color: colors.textPrimary }]}>Pool-Wasservolumen</Text>
              <Text style={[styles.onboardingDesc, { color: colors.textSecondary }]}>
                Um genaue Dosiermengen für Chlor und pH-Regulierer zu berechnen, benötigt die App das Volumen deines Pools in Kubikmetern ($m^3$).
              </Text>
              
              <View style={[styles.inputGroup, { width: '100%', marginTop: 10 }]}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Wasservolumen in $m^3$</Text>
                <TextInput
                  style={[styles.textInput, { 
                    backgroundColor: colors.inputBg, 
                    borderColor: colors.inputBorder,
                    color: colors.textPrimary,
                    textAlign: 'center',
                    fontSize: 18,
                    fontWeight: 'bold'
                  }]}
                  keyboardType="numeric"
                  value={onboardingVolume}
                  onChangeText={setOnboardingVolume}
                  placeholder="25.0"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>

              <View style={styles.onboardingNavRow}>
                <TouchableOpacity style={styles.onboardingBackBtn} onPress={() => setOnboardingStep(1)}>
                  <Text style={[styles.onboardingBackBtnText, { color: colors.textSecondary }]}><Ionicons name="arrow-back" size={14} /> Zurück</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.onboardingBtn, { flex: 1, marginLeft: 16 }]} onPress={() => setOnboardingStep(3)}>
                  <Text style={styles.onboardingBtnText}>Weiter <Ionicons name="arrow-forward" size={16} /></Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* STEP 3: FINISH */}
          {onboardingStep === 3 && (
            <View style={styles.onboardingCard}>
              <View style={styles.onboardingIconContainer}>
                <Ionicons name="checkmark-circle-outline" size={60} color="#10B981" />
              </View>
              <Text style={[styles.onboardingTitle, { color: colors.textPrimary }]}>Bereit für den Start!</Text>
              <Text style={[styles.onboardingDesc, { color: colors.textSecondary }]}>
                Das Poolvolumen wurde erfasst. Alle Messdaten und dein Lagerbestand werden ab jetzt vollständig lokal auf diesem Gerät gesichert.
              </Text>
              <Text style={[styles.onboardingDesc, { color: colors.textSecondary, fontStyle: 'italic', marginTop: -6 }]}>
                Tipp: Über den Setup-Tab kannst du jederzeit ein Backup deiner Daten exportieren.
              </Text>
              
              <View style={styles.onboardingNavRow}>
                <TouchableOpacity style={styles.onboardingBackBtn} onPress={() => setOnboardingStep(2)}>
                  <Text style={[styles.onboardingBackBtnText, { color: colors.textSecondary }]}><Ionicons name="arrow-back" size={14} /> Zurück</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.onboardingBtn, { flex: 1, marginLeft: 16, backgroundColor: '#10B981' }]} onPress={handleCompleteOnboarding}>
                  <Text style={styles.onboardingBtnText}>Loslegen! <Ionicons name="checkmark" size={16} /></Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

        </View>
      </SafeAreaView>
    );
  }

  const latestLog = logs[0];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={activeTheme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.headerBg} />
      
      {/* Header */}
      <View style={[
        styles.header, 
        { 
          backgroundColor: colors.headerBg, 
          borderColor: colors.divider,
          paddingTop: Math.max(16, insets.top)
        }
      ]}>
        <View>
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>PoolMetrics 🌊</Text>
          <Text style={styles.headerSubtitle}>
            {settings ? `Poolvolumen: ${settings.volumeM3} m³` : 'Lade Einstellungen...'}
          </Text>
        </View>
        <TouchableOpacity style={[styles.refreshButton, { backgroundColor: colors.divider }]} onPress={handleRefresh} disabled={isRefreshing}>
          {isRefreshing ? (
            <ActivityIndicator size="small" color={colors.textPrimary} />
          ) : (
            <Ionicons name="refresh-outline" size={18} color={colors.textPrimary} />
          )}
        </TouchableOpacity>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <TouchableOpacity style={styles.errorRetry} onPress={() => fetchData()}>
            <Text style={styles.errorRetryText}>Erneut versuchen</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Content Area */}
      <ScrollView 
        style={styles.mainContent} 
        contentContainerStyle={[
          styles.scrollContent, 
          { paddingBottom: 80 + Math.max(12, insets.bottom) }
        ]}
      >
        
        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <View style={styles.tabContent}>
            
            {/* Update Banner */}
            {isUpdateAvailable && (
              <View style={[styles.updateBanner, { backgroundColor: colors.accentLight, borderColor: colors.accent }]}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="cloud-download-outline" size={20} color={colors.accent} style={{ marginRight: 10 }} />
                  <Text style={[styles.updateBannerText, { color: colors.textPrimary, fontWeight: '700' }]}>
                    Ein neues App-Update steht bereit!
                  </Text>
                </View>
                <TouchableOpacity 
                  style={[styles.updateBannerBtn, { backgroundColor: colors.accent }]} 
                  onPress={async () => {
                    try {
                      await Updates.reloadAsync();
                    } catch (e) {
                      showAlert('Fehler', 'Neustart fehlgeschlagen.');
                    }
                  }}
                >
                  <Text style={styles.updateBannerBtnText}>Neu starten</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Status cards */}
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Aktueller Wasserstatus</Text>
            {latestLog ? (
              <View style={styles.statusCardsRow}>
                {/* pH Card */}
                <View style={[
                  styles.statusCard, 
                  { 
                    backgroundColor: colors.cardBg, 
                    borderColor: colors.cardBorder,
                    borderTopColor: getPhStatusColor(latestLog.ph, settings?.targetPh || 7.2) 
                  }
                ]}>
                  <View style={styles.cardIconWrapper}>
                    <Ionicons name="flask" size={20} color={getPhStatusColor(latestLog.ph, settings?.targetPh || 7.2)} />
                  </View>
                  <Text style={[styles.cardVal, { color: colors.textPrimary }]}>{latestLog.ph.toFixed(2)}</Text>
                  <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>pH-Wert</Text>
                  <Text style={styles.cardTarget}>Ziel: {settings?.targetPh || 7.2}</Text>
                </View>

                {/* Chlorine Card */}
                <View style={[
                  styles.statusCard, 
                  { 
                    backgroundColor: colors.cardBg, 
                    borderColor: colors.cardBorder,
                    borderTopColor: getChlorineStatusColor(latestLog.chlorine, settings?.targetChlorine || 1.0) 
                  }
                ]}>
                  <View style={styles.cardIconWrapper}>
                    <Ionicons name="shield-checkmark" size={20} color={getChlorineStatusColor(latestLog.chlorine, settings?.targetChlorine || 1.0)} />
                  </View>
                  <Text style={[styles.cardVal, { color: colors.textPrimary }]}>{latestLog.chlorine.toFixed(2)}</Text>
                  <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Chlor (ppm)</Text>
                  <Text style={styles.cardTarget}>Ziel: {settings?.targetChlorine || 1.0}</Text>
                </View>

                {/* Temp Card */}
                <View style={[
                  styles.statusCard, 
                  { 
                    backgroundColor: colors.cardBg, 
                    borderColor: colors.cardBorder,
                    borderTopColor: colors.accent 
                  }
                ]}>
                  <View style={styles.cardIconWrapper}>
                    <Ionicons name="thermometer" size={20} color={colors.accent} />
                  </View>
                  <Text style={[styles.cardVal, { color: colors.textPrimary }]}>
                    {latestLog.temperature !== null ? `${latestLog.temperature.toFixed(1)}°C` : 'N/A'}
                  </Text>
                  <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Wasser-Temp.</Text>
                  <Text style={styles.cardTarget}>Zustand: {latestLog.cloudy ? 'Trüb ⚠️' : 'Klar ✅'}</Text>
                </View>

                {/* CYA Card */}
                <View style={[
                  styles.statusCard, 
                  { 
                    backgroundColor: colors.cardBg, 
                    borderColor: colors.cardBorder,
                    borderTopColor: getCyaStatusColor(latestLog.cya !== undefined ? latestLog.cya : 0) 
                  }
                ]}>
                  <View style={styles.cardIconWrapper}>
                    <Ionicons name="water" size={20} color={getCyaStatusColor(latestLog.cya !== undefined ? latestLog.cya : 0)} />
                  </View>
                  <Text style={[styles.cardVal, { color: colors.textPrimary }]}>
                    {latestLog.cya !== undefined ? `${latestLog.cya} ppm` : '0 ppm'}
                  </Text>
                  <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>Cyanursäure</Text>
                  <Text style={styles.cardTarget}>Ideal: 10 - 30 ppm</Text>
                </View>
              </View>
            ) : (
              <View style={[styles.noDataCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <Text style={styles.noDataText}>Noch keine Messungen geloggt.</Text>
                <TouchableOpacity style={[styles.primaryButton, { backgroundColor: colors.accent }]} onPress={() => setActiveTab('logs')}>
                  <Text style={styles.primaryButtonText}>Messung eintragen</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Recommendations */}
            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.textPrimary }]}>Chemikalien-Empfehlungen</Text>
            {latestRecommendations.length > 0 ? (
              latestRecommendations.map((rec, i) => (
                <View key={i} style={[styles.recommendationCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.recHeader}>
                    <Ionicons name="color-filter-outline" size={16} color={colors.accent} style={{ marginRight: 6 }} />
                    <Text style={[styles.recChemName, { color: colors.textPrimary }]}>{rec.chemicalName}</Text>
                  </View>
                  <Text style={[styles.recMessage, { color: colors.textSecondary }]}>{rec.message}</Text>
                  
                  {rec.chemicalType !== 'OTHER' && (
                    <View style={styles.recMetaRow}>
                      <Text style={styles.recStockText}>
                        Lagerbestand: {rec.stockAvailable.toLocaleString()} {rec.unit} 
                        {rec.stockAvailable < rec.amountNeeded ? ' (Mangel! ⚠️)' : ' (Ausreichend ✅)'}
                      </Text>
                    </View>
                  )}
                  
                  {rec.chemicalType === 'OTHER' ? null : rec.chemicalId ? (
                    <TouchableOpacity 
                      style={[
                        styles.recDoseButton,
                        { backgroundColor: colors.statusOk },
                        rec.stockAvailable < rec.amountNeeded && styles.disabledButton
                      ]}
                      onPress={() => handleApplyDose(rec)}
                      disabled={rec.stockAvailable < rec.amountNeeded}
                    >
                      <Text style={styles.recDoseButtonText}><Ionicons name="beaker-outline" size={13} /> {rec.amountNeeded} {rec.unit} jetzt dosieren</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.warningContainer}>
                      <Text style={styles.warningText}>Registriere diese Chemie im Lager, um Dosen zu buchen.</Text>
                    </View>
                  )}
                </View>
              ))
            ) : latestLog ? (
              <View style={[styles.allGoodCard, { backgroundColor: colors.allGoodBg, borderColor: colors.allGoodBorder }]}>
                <Text style={[styles.allGoodText, { color: colors.statusOk }]}>
                  <Ionicons name="checkmark-circle" size={16} /> Alle Werte im optimalen Bereich! Keine Chemie benötigt.
                </Text>
              </View>
            ) : null}

            {/* Quick Actions */}
            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.textPrimary }]}>Schnellzugriff</Text>
            <View style={styles.quickActionsRow}>
              <TouchableOpacity style={[styles.actionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]} onPress={() => setActiveTab('logs')}>
                <Ionicons name="create-outline" size={24} color={colors.accent} style={{ marginBottom: 6 }} />
                <Text style={[styles.actionTitle, { color: colors.textPrimary }]}>Werte messen</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={[styles.actionCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]} onPress={() => setActiveTab('inventory')}>
                <Ionicons name="cube-outline" size={24} color={colors.accent} style={{ marginBottom: 6 }} />
                <Text style={[styles.actionTitle, { color: colors.textPrimary }]}>Lager verwalten</Text>
              </TouchableOpacity>
            </View>

          </View>
        )}

        {/* TAB 2: MESSUNG EINTRAGEN */}
        {activeTab === 'logs' && (
          <View style={styles.tabContent}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Messung hinzufügen</Text>
            
            <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>pH-Wert (z.B. 7.2)</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={logPh}
                  onChangeText={setLogPh}
                  placeholder="7.2"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Freies Chlor (mg/l oder ppm)</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={logChlorine}
                  onChangeText={setLogChlorine}
                  placeholder="1.0"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Wassertemperatur (°C, optional)</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={logTemp}
                  onChangeText={setLogTemp}
                  placeholder="24.0"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Cyanursäure / Stabilisator (ppm)</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={logCya}
                  onChangeText={setLogCya}
                  placeholder="20"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>

              <View style={[styles.switchGroup, { borderColor: colors.divider }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Trübes Wasser</Text>
                  <Text style={styles.switchDesc}>Ist das Wasser milchig oder grünlich?</Text>
                </View>
                <Switch
                  value={logCloudy}
                  onValueChange={setLogCloudy}
                  trackColor={{ false: colors.inputBorder, true: colors.statusOk }}
                  thumbColor={logCloudy ? '#FFF' : '#94A3B8'}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Notizen / Bemerkung (optional)</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  multiline
                  numberOfLines={3}
                  value={logNotes}
                  onChangeText={setLogNotes}
                  placeholder="z.B. Filter rückgespült..."
                  placeholderTextColor={colors.textSecondary}
                />
              </View>

              <TouchableOpacity style={[styles.submitButton, { backgroundColor: colors.accent }]} onPress={handleAddLog}>
                <Text style={styles.submitButtonText}><Ionicons name="save-outline" size={14} /> Messung speichern & auswerten</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* TAB 3: INVENTORY / LAGER */}
        {activeTab === 'inventory' && (
          <View style={styles.tabContent}>
            
            {/* Header + Add Button */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Chemie-Lager</Text>
              <TouchableOpacity 
                style={[styles.addChemHeaderBtn, { backgroundColor: colors.accentLight, borderColor: colors.accent }]} 
                onPress={() => setShowAddChem(!showAddChem)}
              >
                <Text style={[styles.addChemHeaderBtnText, { color: colors.accent }]}>
                  {showAddChem ? <><Ionicons name="close" size={11} /> Schließen</> : <><Ionicons name="add" size={11} /> Neu</>}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Add Chemical Form */}
            {showAddChem && (
              <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, marginBottom: 20 }]}>
                <Text style={styles.formCardSubTitle}>Neue Chemikalie hinzufügen</Text>
                
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Name der Chemikalie</Text>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                    value={newChemName}
                    onChangeText={setNewChemName}
                    placeholder="z.B. pH-Minus Granulat Premium"
                    placeholderTextColor={colors.textSecondary}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Kategorie</Text>
                  <View style={styles.typeSelector}>
                    {(['PH_MINUS', 'PH_PLUS', 'CHLORINE', 'FLOCCULANT', 'ALGAECIDE', 'OTHER'] as const).map(t => (
                      <TouchableOpacity
                        key={t}
                        style={[
                          styles.typeButton, 
                          { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                          newChemType === t && { backgroundColor: colors.accent, borderColor: colors.accent }
                        ]}
                        onPress={() => setNewChemType(t)}
                      >
                        <Text style={[
                          styles.typeButtonText, 
                          { color: colors.textSecondary },
                          newChemType === t && { color: '#FFF' }
                        ]}>
                          {t.replace('_', ' ')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.rowInputs}>
                  <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Bestand</Text>
                    <TextInput
                      style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                      keyboardType="numeric"
                      value={newChemStock}
                      onChangeText={setNewChemStock}
                    />
                  </View>
                  <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Kapazität</Text>
                    <TextInput
                      style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                      keyboardType="numeric"
                      value={newChemCapacity}
                      onChangeText={setNewChemCapacity}
                    />
                  </View>
                  <View style={[styles.inputGroup, { flex: 0.5 }]}>
                    <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Einheit</Text>
                    <TextInput
                      style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                      value={newChemUnit}
                      onChangeText={setNewChemUnit}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>
                    {newChemType === 'CHLORINE' 
                      ? 'Aktivchlorgehalt (%)' 
                      : (newChemType === 'PH_MINUS' || newChemType === 'PH_PLUS') 
                      ? 'Dosierung (g) pro m³ für 0.1 pH-Differenz'
                      : newChemType === 'FLOCCULANT'
                      ? 'Dosierungsfaktor pro m³ (z.B. 0.02 für Kartusche oder 5 für ml)'
                      : 'Dosierungsfaktor pro m³'}
                  </Text>
                  <Text style={styles.inputDesc}>
                    {newChemType === 'CHLORINE'
                      ? 'Der prozentuale Anteil an aktivem Chlor auf der Packung (z.B. 60 für 60% Granulat oder 12 für Flüssigchlor).'
                      : (newChemType === 'PH_MINUS' || newChemType === 'PH_PLUS')
                      ? 'Menge in Gramm, um den pH-Wert in 1m³ Wasser um 0.1 zu ändern (Standard ist meist 10).'
                      : 'Erforderliche Standardmenge pro Kubikmeter Poolwasser.'}
                  </Text>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                    keyboardType="numeric"
                    value={newChemDose}
                    onChangeText={setNewChemDose}
                  />
                </View>

                <TouchableOpacity style={[styles.submitButton, { backgroundColor: colors.accent }]} onPress={handleAddChemical}>
                  <Text style={styles.submitButtonText}><Ionicons name="checkmark-circle-outline" size={14} /> Chemikalie speichern</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Refill Dialog (simulated inside UI) */}
            {refillChemId && (
              <View style={[styles.refillDialog, { borderColor: colors.accent, backgroundColor: colors.cardBg }]}>
                <Text style={[styles.refillTitle, { color: colors.textPrimary }]}>
                  Bestand auffüllen ({inventory.find(c => c.id === refillChemId)?.name})
                </Text>
                <View style={styles.refillRow}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginRight: 12, backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                    keyboardType="numeric"
                    value={refillQuantity}
                    onChangeText={setRefillQuantity}
                    placeholder={`Menge in ${inventory.find(c => c.id === refillChemId)?.unit}`}
                    placeholderTextColor={colors.textSecondary}
                  />
                  <TouchableOpacity style={[styles.refillConfirmBtn, { backgroundColor: colors.accent }]} onPress={handleRefillStock}>
                    <Text style={styles.refillConfirmText}>Hinzufügen</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.refillCancelBtn} onPress={() => setRefillChemId(null)}>
                    <Text style={{ color: colors.textSecondary }}>Abbrechen</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Inventory List */}
            {inventory.length > 0 ? (
              inventory.map((chem) => {
                const fillPercent = Math.max(0, Math.min(100, (chem.currentStock / chem.capacity) * 100));
                let stockColor = colors.statusOk;
                if (fillPercent < 20) stockColor = colors.statusDanger;
                else if (fillPercent < 50) stockColor = colors.statusWarning;

                return (
                  <View key={chem.id} style={[styles.chemCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                    <View style={styles.chemHeader}>
                      <View>
                        <Text style={[styles.chemName, { color: colors.textPrimary }]}>{chem.name}</Text>
                        <Text style={[styles.chemCategory, { color: colors.accent }]}>Kategorie: {chem.type.replace('_', ' ')}</Text>
                      </View>
                      <TouchableOpacity 
                        style={styles.deleteChemBtn} 
                        onPress={() => handleDeleteChemical(chem.id, chem.name)}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.statusDanger} />
                      </TouchableOpacity>
                    </View>

                    {/* Progress Bar */}
                    <View style={styles.stockProgressWrapper}>
                      <View style={styles.progressLabels}>
                        <Text style={[styles.progressLabelLeft, { color: colors.textPrimary }]}>
                          {chem.currentStock.toLocaleString()} {chem.unit} übrig
                        </Text>
                        <Text style={[styles.progressLabelRight, { color: colors.textSecondary }]}>
                          von {chem.capacity.toLocaleString()} {chem.unit} ({Math.round(fillPercent)}%)
                        </Text>
                      </View>
                      <View style={[styles.progressBarBg, { backgroundColor: colors.inputBg }]}>
                        <View style={[styles.progressBarFill, { width: `${fillPercent}%`, backgroundColor: stockColor }]} />
                      </View>
                    </View>

                    {/* Meta info */}
                    <View style={[styles.chemMetaRow, { borderColor: colors.divider }]}>
                      <Text style={[styles.chemMetaText, { color: colors.textSecondary }]}>
                        {chem.type === 'CHLORINE'
                          ? `Aktivchlorgehalt: ${chem.dosePerM3}%`
                          : (chem.type === 'PH_MINUS' || chem.type === 'PH_PLUS')
                          ? `Dosierfaktor: ${chem.dosePerM3} ${chem.unit}/m³ für 0.1 pH`
                          : `Dosierfaktor: ${chem.dosePerM3} ${chem.unit}/m³`}
                      </Text>
                      <TouchableOpacity 
                        style={[styles.refillBtn, { backgroundColor: colors.accentLight, borderColor: colors.accent }]} 
                        onPress={() => {
                          setRefillChemId(chem.id);
                          setRefillQuantity('');
                        }}
                      >
                        <Text style={[styles.refillBtnText, { color: colors.accent }]}><Ionicons name="add" size={10} /> Auffüllen</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            ) : (
              <View style={[styles.noDataCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <Text style={styles.noDataText}>Keine Chemikalien registriert.</Text>
              </View>
            )}
          </View>
        )}

        {/* TAB 4: HISTORY / VERLAUF */}
        {activeTab === 'history' && (
          <View style={styles.tabContent}>
            
            {/* Trends Section */}
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Trend-Diagramme (Letzte 7 Tage)</Text>
            <View style={styles.cardContainer}>
              <TrendsChart 
                logs={logs} 
                targetPh={settings?.targetPh || 7.2} 
                targetChlorine={settings?.targetChlorine || 1.0} 
                activeTheme={activeTheme}
              />
            </View>

            {/* Doses Logs */}
            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.textPrimary }]}>Chemikalien-Dosen Historie</Text>
            {doses.length > 0 ? (
              doses.map((dose) => (
                <View key={dose.id} style={[styles.historyCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.historyHeader}>
                    <Text style={[styles.historyChemName, { color: colors.textPrimary }]}>
                      <Ionicons name="flask-outline" size={14} color={colors.accent} /> {dose.chemical?.name || 'Gelöschte Chemie'}
                    </Text>
                    <Text style={[styles.historyDoseQty, { color: colors.statusWarning }]}>-{dose.quantity} {dose.chemical?.unit}</Text>
                  </View>
                  <Text style={[styles.historyDate, { color: colors.textSecondary }]}>
                    {new Date(dose.timestamp).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                  {dose.notes && <Text style={[styles.historyNotes, { borderColor: colors.divider, color: colors.textSecondary }]}>Notiz: {dose.notes}</Text>}
                </View>
              ))
            ) : (
              <View style={[styles.noDataCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <Text style={styles.noDataText}>Noch keine Dosierungen dokumentiert.</Text>
              </View>
            )}

            {/* Measurements Logs */}
            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.textPrimary }]}>Messwerte Historie</Text>
            {logs.length > 0 ? (
              logs.map((log) => (
                <View key={log.id} style={[styles.historyCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                  <View style={styles.historyHeader}>
                    <Text style={[styles.historyDateTitle, { color: colors.textPrimary }]}>
                      <Ionicons name="calendar-outline" size={14} color={colors.accent} /> {new Date(log.timestamp).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </Text>
                    <Text style={[styles.historyTemp, { color: colors.accent }]}>
                      {log.temperature !== null ? `${log.temperature.toFixed(1)} °C` : 'N/A'}
                    </Text>
                  </View>
                  
                  <View style={[styles.historyMetricsRow, { backgroundColor: colors.inputBg }]}>
                    <View style={styles.metricItem}>
                      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>pH-Wert:</Text>
                      <Text style={[styles.metricVal, { color: getPhStatusColor(log.ph, settings?.targetPh || 7.2) }]}>
                        {log.ph.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Chlor (ppm):</Text>
                      <Text style={[styles.metricVal, { color: getChlorineStatusColor(log.chlorine, settings?.targetChlorine || 1.0) }]}>
                        {log.chlorine.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>CYA (ppm):</Text>
                      <Text style={[styles.metricVal, { color: getCyaStatusColor(log.cya !== undefined ? log.cya : 0) }]}>
                        {log.cya !== undefined ? log.cya : 0}
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Wasser:</Text>
                      <Text style={[styles.metricVal, { color: colors.textPrimary }]}>{log.cloudy ? 'Trüb ⚠️' : 'Klar ✅'}</Text>
                    </View>
                  </View>
                  
                  {log.notes && (
                    <Text style={[styles.historyNotes, { borderColor: colors.divider, color: colors.textSecondary }]}>Notiz: {log.notes}</Text>
                  )}
                </View>
              ))
            ) : (
              <View style={[styles.noDataCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
                <Text style={styles.noDataText}>Keine Messdaten eingetragen.</Text>
              </View>
            )}

          </View>
        )}

        {/* TAB 5: SETTINGS / EINSTELLUNGEN */}
        {activeTab === 'settings' && (
          <View style={styles.tabContent}>
            
            {/* Theme selector */}
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Design & Darstellung</Text>
            <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder, marginBottom: 20 }]}>
              <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Farbthema der App</Text>
              <View style={styles.themeSelectorContainer}>
                
                {/* System */}
                <TouchableOpacity 
                  style={[
                    styles.themeButton, 
                    { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                    themeMode === 'system' && { backgroundColor: colors.accent, borderColor: colors.accent }
                  ]}
                  onPress={() => handleThemeChange('system')}
                >
                  <Ionicons name="phone-portrait-outline" size={16} color={themeMode === 'system' ? '#FFF' : colors.textPrimary} style={{ marginRight: 6 }} />
                  <Text style={[styles.themeButtonText, { color: themeMode === 'system' ? '#FFF' : colors.textPrimary }]}>System</Text>
                </TouchableOpacity>

                {/* Light */}
                <TouchableOpacity 
                  style={[
                    styles.themeButton, 
                    { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                    themeMode === 'light' && { backgroundColor: colors.accent, borderColor: colors.accent }
                  ]}
                  onPress={() => handleThemeChange('light')}
                >
                  <Ionicons name="sunny-outline" size={16} color={themeMode === 'light' ? '#FFF' : colors.textPrimary} style={{ marginRight: 6 }} />
                  <Text style={[styles.themeButtonText, { color: themeMode === 'light' ? '#FFF' : colors.textPrimary }]}>Hell</Text>
                </TouchableOpacity>

                {/* Dark */}
                <TouchableOpacity 
                  style={[
                    styles.themeButton, 
                    { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                    themeMode === 'dark' && { backgroundColor: colors.accent, borderColor: colors.accent }
                  ]}
                  onPress={() => handleThemeChange('dark')}
                >
                  <Ionicons name="moon-outline" size={16} color={themeMode === 'dark' ? '#FFF' : colors.textPrimary} style={{ marginRight: 6 }} />
                  <Text style={[styles.themeButtonText, { color: themeMode === 'dark' ? '#FFF' : colors.textPrimary }]}>Dunkel</Text>
                </TouchableOpacity>
                
              </View>
            </View>

            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Pool-Einstellungen</Text>
            <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Pool-Wasservolumen ($m^3$)</Text>
                <Text style={styles.inputDesc}>Wichtig für die exakten Dosierungsberechnungen.</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={setVolume}
                  onChangeText={setSetVolume}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Ziel-pH-Wert</Text>
                <Text style={styles.inputDesc}>Standard für Pools liegt zwischen 7.0 und 7.4. Ideal: 7.2.</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={setTargetPh}
                  onChangeText={setSetTargetPh}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.textPrimary }]}>Ziel-Chlorwert (mg/l oder ppm)</Text>
                <Text style={styles.inputDesc}>Standardwert: 1.0 mg/l (Spannweite: 0.5 - 1.5).</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.textPrimary }]}
                  keyboardType="numeric"
                  value={setTargetChlorine}
                  onChangeText={setSetTargetChlorine}
                />
              </View>

              <TouchableOpacity style={[styles.submitButton, { backgroundColor: colors.accent }]} onPress={handleSaveSettings}>
                <Text style={styles.submitButtonText}><Ionicons name="save-outline" size={14} /> Einstellungen speichern</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.textPrimary }]}>Daten sichern & wiederherstellen</Text>
            <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
              <Text style={styles.inputDesc}>
                Exportiere deine Messdaten und deinen Lagerbestand als Backup-Datei. Diese kann später auf jedem Gerät wieder importiert werden.
              </Text>
              
              <View style={styles.backupButtonsRow}>
                <TouchableOpacity style={[styles.submitButton, { flex: 1, marginRight: 8, backgroundColor: colors.statusOk }]} onPress={handleExport}>
                  <Text style={styles.submitButtonText}><Ionicons name="share-outline" size={14} /> Exportieren</Text>
                </TouchableOpacity>
                
                <TouchableOpacity style={[styles.submitButton, { flex: 1, backgroundColor: colors.accent }]} onPress={handleImport}>
                  <Text style={styles.submitButtonText}><Ionicons name="download-outline" size={14} /> Importieren</Text>
                </TouchableOpacity>
              </View>
            </View>

            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.textPrimary }]}>App-Updates</Text>
            <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.cardBorder }]}>
              <Text style={styles.inputDesc}>
                Prüfe, ob eine neuere Version der App auf den EAS-Servern verfügbar ist und installiere diese direkt.
              </Text>
              
              {isUpdateAvailable && (
                <Text style={[styles.updateReadyText, { color: colors.statusOk, fontWeight: '700', marginBottom: 12 }]}>
                  <Ionicons name="checkmark-circle-outline" size={14} /> Ein neues Update wurde heruntergeladen!
                </Text>
              )}
              
              <TouchableOpacity 
                style={[styles.submitButton, { backgroundColor: colors.accent }]} 
                onPress={handleCheckForUpdatesManual}
                disabled={isCheckingUpdate}
              >
                {isCheckingUpdate ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.submitButtonText}>
                    <Ionicons name="refresh-circle-outline" size={14} /> {isUpdateAvailable ? 'App neu starten' : 'Update prüfen & durchführen'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionTitle, { marginTop: 24, color: colors.statusDanger }]}>Gefahrenbereich</Text>
            <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.statusDanger }]}>
              <Text style={[styles.inputDesc, { color: colors.textSecondary }]}>
                Setzt die App vollständig auf den Auslieferungszustand zurück. Alle Einstellungen, Messwerte und dein Lagerbestand werden unwiderruflich gelöscht.
              </Text>
              
              <TouchableOpacity style={[styles.submitButton, { backgroundColor: colors.statusDanger, marginTop: 12 }]} onPress={handleResetData}>
                <Text style={styles.submitButtonText}><Ionicons name="trash-outline" size={14} /> App-Daten zurücksetzen</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.aboutCard, { backgroundColor: colors.accentLight, borderColor: colors.accent }]}>
              <Text style={[styles.aboutTitle, { color: colors.accent }]}>Über PoolMetrics 🌊</Text>
              <Text style={[styles.aboutText, { color: colors.textSecondary }]}>
                Diese React Native-App wurde erstellt, um die chemische Poolpflege zu automatisieren. 
                Die Berechnungen basieren auf wissenschaftlichen Dosierungsformeln für Pools. 
                Die Daten werden persistent im lokalen Speicher deines Geräts gesichert.
              </Text>
            </View>
          </View>
        )}

      </ScrollView>

      {/* Navigation Footer */}
      <View style={[
        styles.footer, 
        { 
          backgroundColor: colors.footerBg, 
          borderColor: colors.divider,
          paddingBottom: Math.max(12, insets.bottom),
          height: 60 + Math.max(12, insets.bottom)
        }
      ]}>
        <TouchableOpacity 
          style={[styles.footerTab, activeTab === 'dashboard' && styles.footerTabActive]}
          onPress={() => setActiveTab('dashboard')}
        >
          <Ionicons name={activeTab === 'dashboard' ? 'home' : 'home-outline'} size={22} color={activeTab === 'dashboard' ? colors.accent : colors.textSecondary} />
          <Text style={[styles.tabText, { color: activeTab === 'dashboard' ? colors.accent : colors.textSecondary }]}>Status</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.footerTab, activeTab === 'logs' && styles.footerTabActive]}
          onPress={() => setActiveTab('logs')}
        >
          <Ionicons name={activeTab === 'logs' ? 'water' : 'water-outline'} size={22} color={activeTab === 'logs' ? colors.accent : colors.textSecondary} />
          <Text style={[styles.tabText, { color: activeTab === 'logs' ? colors.accent : colors.textSecondary }]}>Messen</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.footerTab, activeTab === 'inventory' && styles.footerTabActive]}
          onPress={() => setActiveTab('inventory')}
        >
          <Ionicons name={activeTab === 'inventory' ? 'cube' : 'cube-outline'} size={22} color={activeTab === 'inventory' ? colors.accent : colors.textSecondary} />
          <Text style={[styles.tabText, { color: activeTab === 'inventory' ? colors.accent : colors.textSecondary }]}>Lager</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.footerTab, activeTab === 'history' && styles.footerTabActive]}
          onPress={() => setActiveTab('history')}
        >
          <Ionicons name={activeTab === 'history' ? 'stats-chart' : 'stats-chart-outline'} size={22} color={activeTab === 'history' ? colors.accent : colors.textSecondary} />
          <Text style={[styles.tabText, { color: activeTab === 'history' ? colors.accent : colors.textSecondary }]}>Verlauf</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.footerTab, activeTab === 'settings' && styles.footerTabActive]}
          onPress={() => setActiveTab('settings')}
        >
          <Ionicons name={activeTab === 'settings' ? 'settings' : 'settings-outline'} size={22} color={activeTab === 'settings' ? colors.accent : colors.textSecondary} />
          <Text style={[styles.tabText, { color: activeTab === 'settings' ? colors.accent : colors.textSecondary }]}>Setup</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Main Container & Loading
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 15,
  },
  
  // Header
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    color: '#3B82F6',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  refreshButton: {
    padding: 8,
    borderRadius: 8,
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Error Banner
  errorBanner: {
    backgroundColor: '#EF4444',
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
    flex: 1,
  },
  errorRetry: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    marginLeft: 12,
  },
  errorRetryText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },

  // Main Scroll View
  mainContent: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100, // space for footer
  },
  tabContent: {
    width: '100%',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: 0.3,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  // Dashboard Tab Styles
  statusCardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 20,
    width: '100%',
  },
  statusCard: {
    width: '48%',
    borderRadius: 14,
    borderWidth: 1,
    borderTopWidth: 4,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  cardIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(59, 130, 246, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardVal: {
    fontSize: 18,
    fontWeight: '800',
  },
  cardLabel: {
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
  },
  cardTarget: {
    color: '#64748B',
    fontSize: 9,
    marginTop: 4,
  },
  noDataCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  noDataText: {
    color: '#64748B',
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },
  primaryButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  primaryButtonText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  
  // Recommendations Card
  recommendationCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  recHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  recChemName: {
    fontWeight: '700',
    fontSize: 14,
  },
  recMessage: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  recMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  recStockText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '500',
  },
  recDoseButton: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  recDoseButtonText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 12,
  },
  disabledButton: {
    backgroundColor: '#334155',
    opacity: 0.5,
  },
  warningContainer: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.2)',
  },
  warningText: {
    color: '#F59E0B',
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '500',
  },
  allGoodCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  allGoodText: {
    fontWeight: '600',
    fontSize: 13,
    textAlign: 'center',
  },
  
  // Quick Actions
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  actionCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  actionTitle: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Form Styles (Logs & Settings)
  formCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  formCardSubTitle: {
    color: '#3B82F6',
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 14,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputDesc: {
    color: '#64748B',
    fontSize: 11,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
  },
  textArea: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  switchGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchDesc: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  submitButton: {
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 14,
  },

  // Inventory / Chemical Screen
  addChemHeaderBtn: {
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  addChemHeaderBtnText: {
    fontWeight: '700',
    fontSize: 11,
  },
  rowInputs: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  typeSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typeButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
  },
  typeButtonText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  chemCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  chemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  chemName: {
    fontSize: 15,
    fontWeight: '700',
  },
  chemCategory: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
    textTransform: 'uppercase',
  },
  deleteChemBtn: {
    padding: 4,
  },
  stockProgressWrapper: {
    marginTop: 12,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  progressLabelLeft: {
    fontSize: 11,
    fontWeight: '600',
  },
  progressLabelRight: {
    fontSize: 11,
  },
  progressBarBg: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  chemMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  chemMetaText: {
    fontSize: 11,
  },
  refillBtn: {
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  refillBtnText: {
    fontWeight: 'bold',
    fontSize: 10,
  },
  
  // Refill Inline Dialog
  refillDialog: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
  },
  refillTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  refillRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  refillConfirmBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginRight: 6,
  },
  refillConfirmText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  refillCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 10,
  },

  // History Screen
  cardContainer: {
    marginBottom: 12,
  },
  historyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyChemName: {
    fontWeight: '700',
    fontSize: 13,
  },
  historyDoseQty: {
    fontWeight: 'bold',
    fontSize: 13,
  },
  historyDate: {
    fontSize: 10,
    marginTop: 2,
  },
  historyNotes: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 6,
    paddingTop: 4,
    borderTopWidth: 0.5,
  },
  historyDateTitle: {
    fontWeight: 'bold',
    fontSize: 12,
  },
  historyTemp: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyMetricsRow: {
    flexDirection: 'row',
    marginTop: 8,
    borderRadius: 8,
    padding: 8,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 9,
    marginBottom: 2,
  },
  metricVal: {
    fontSize: 12,
    fontWeight: 'bold',
  },

  // Theme Selector inside Settings
  themeSelectorContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
  },
  themeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  themeButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Settings
  aboutCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginTop: 20,
  },
  aboutTitle: {
    fontWeight: 'bold',
    fontSize: 13,
    marginBottom: 6,
  },
  aboutText: {
    fontSize: 11,
    lineHeight: 16,
  },
  backupButtonsRow: {
    flexDirection: 'row',
    marginTop: 8,
  },

  // Footer Navigation Bar
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  footerTab: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    height: '100%',
    opacity: 0.5,
  },
  footerTabActive: {
    opacity: 1,
  },
  tabText: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },

  // --- ONBOARDING STYLES ---
  onboardingWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  onboardingProgress: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 32,
  },
  onboardingDot: {
    width: 24,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#334155',
    opacity: 0.3,
  },
  onboardingDotActive: {
    backgroundColor: '#3B82F6',
    opacity: 1,
  },
  onboardingCard: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  onboardingIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  onboardingTitle: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
    letterSpacing: 0.3,
  },
  onboardingDesc: {
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  onboardingBtn: {
    backgroundColor: '#3B82F6',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  onboardingBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  onboardingNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  onboardingBackBtn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  onboardingBackBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  
  // App-Updates Styles
  updateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    width: '100%',
  },
  updateBannerText: {
    fontSize: 12,
    flexShrink: 1,
    marginRight: 8,
  },
  updateBannerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  updateBannerBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  updateReadyText: {
    fontSize: 13,
  },
});

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}
