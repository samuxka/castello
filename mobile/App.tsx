import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
  TextInput,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Font from 'expo-font';
import {
  Outfit_300Light,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
} from '@expo-google-fonts/outfit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { canUseBiometricLogin, getBiometricLoginProfile, hasSavedBiometricLogin, readBiometricLogin, removeBiometricLogin, saveBiometricLogin } from './src/lib/biometricLogin';
import {
  authenticateEmployee,
  clearActiveEmployee,
  confirmCurrentEmployeePin,
  fetchEmployees,
  fetchEmployeeTimeEntries,
  fetchSites,
  getActiveEmployee,
  registerTimeEntry,
  updateEmployeeAvatar,
  fetchCompanyNotifications,
  markNotificationAsRead,
  fetchAbsenceJustifications,
  sendAbsenceReminderEmail,
  fetchAssignedVehicle,
  fetchCompanyMobile,
} from './src/lib/supabase';
import {
  Company,
  CompanyNotification,
  ConstructionSite,
  EmployeeProfile,
  EntryType,
  TimeEntry,
  Vehicle,
} from './src/types';
import { HomeScreen } from './src/screens/HomeScreen';
import { ObrasScreen } from './src/screens/ObrasScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SiteDetailScreen } from './src/screens/SiteDetailScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { SettingsModal } from './src/screens/SettingsModal';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { VehicleScreen } from './src/screens/VehicleScreen';
import { setupAlarmNotifications } from './src/utils/alarmService';
import { DialogProvider, showCustomAlert } from './src/context/DialogContext';

import { MobileWorkspace, type MobilePage } from './src/components/MobileWorkspace';
import { MobilePaletteContext } from './src/theme/MobilePalette';
import { getMobileThemeColors } from './src/theme/designTokens';

type ThemeMode = 'light' | 'dark';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('light');
  useEffect(() => {
    Font.loadAsync({
      Outfit: Outfit_400Regular,
      Outfit_300Light,
      Outfit_400Regular,
      Outfit_500Medium,
      Outfit_600SemiBold,
      Outfit_700Bold,
    })
      .then(() => {
        const TextAny = Text as any;
        TextAny.defaultProps = TextAny.defaultProps || {};
        TextAny.defaultProps.style = [{ fontFamily: 'Outfit' }, TextAny.defaultProps.style];

        const TextInputAny = TextInput as any;
        TextInputAny.defaultProps = TextInputAny.defaultProps || {};
        TextInputAny.defaultProps.style = [
          { fontFamily: 'Outfit' },
          TextInputAny.defaultProps.style,
        ];
      })
      .catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <DialogProvider isDark={theme === 'dark'}>
        <MainApp theme={theme} setTheme={setTheme} />
      </DialogProvider>
    </SafeAreaProvider>
  );
}

function MainApp({ theme, setTheme }: { theme: ThemeMode; setTheme: (theme: ThemeMode) => void }) {
  const isDark = theme === 'dark';

  const [activeTab, setActiveTab] = useState<MobilePage>('inicio');
  const [selectedSiteDetail, setSelectedSiteDetail] = useState<ConstructionSite | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sites, setSites] = useState<ConstructionSite[]>([]);
  const [currentEmployee, setCurrentEmployee] = useState<EmployeeProfile | null>(null);
  const themeKey = currentEmployee ? `@castello:theme_${currentEmployee.id}` : null;
  useEffect(() => {
    let active = true;
    setTheme('light');
    if (themeKey) {
      void AsyncStorage.getItem(themeKey).then(saved => {
        if (active && saved === 'dark') setTheme('dark');
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [themeKey]);

  const toggleTheme = () => {
    if (!themeKey) return;
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void AsyncStorage.setItem(themeKey, next).catch(() => {});
  };
  const [company, setCompany] = useState<Company | null>(null);
  const [assignedVehicle, setAssignedVehicle] = useState<Vehicle | null>(null);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [hasBiometricsSaved, setHasBiometricsSaved] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  // Notificações da Empresa & Lembrete de Falta
  const [notifications, setNotifications] = useState<CompanyNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [pendingAbsenceDate, setPendingAbsenceDate] = useState<string | null>(null);
  const [calendarInitialDate, setCalendarInitialDate] = useState<string | null>(null);
  const [calendarAutoOpenJustif, setCalendarAutoOpenJustif] = useState<boolean>(false);

  const unreadNotificationsCount = notifications.filter((n) => !n.is_read).length;

  const checkUnexcusedAbsences = async (
    emp: EmployeeProfile,
    empEntries: TimeEntry[]
  ) => {
    try {
      const today = new Date();
      const todayStr = today.toISOString().slice(0, 10);
      const admissionStr =
        emp.admission_date ||
        (emp.created_at ? emp.created_at.slice(0, 10) : todayStr);

      const justifs = await fetchAbsenceJustifications(emp.id);

      // Percorre os últimos 30 dias anteriores a hoje
      for (let offset = 1; offset <= 30; offset++) {
        const d = new Date(Date.now() - offset * 86400000);
        const dayOfWeek = d.getDay();
        // Apenas dias úteis de trabalho (Segunda a Sexta)
        if (dayOfWeek === 0 || dayOfWeek === 6) continue;

        const dateStr = d.toISOString().slice(0, 10);
        if (dateStr < admissionStr) break;

        const hasEntry = empEntries.some((e) => e.work_date === dateStr);
        if (!hasEntry) {
          const hasJustif = justifs.some((j) => j.date === dateStr);
          if (!hasJustif) {
            // Falta não justificada encontrada!

            // 1. Envia e-mail de lembrete (uma única vez por falta)
            const emailKey = `@castello:email_sent_${emp.id}_${dateStr}`;
            const emailSent = await AsyncStorage.getItem(emailKey);
            if (!emailSent) {
              await sendAbsenceReminderEmail(emp.email, emp.full_name, dateStr);
              await AsyncStorage.setItem(emailKey, 'true');
            }

            // 2. Verifica se o popup para esta data está adiado (snooze) ou esquecido
            const snoozeKey = `@castello:snooze_${emp.id}_${dateStr}`;
            const snoozeVal = await AsyncStorage.getItem(snoozeKey);
            if (snoozeVal === 'dismissed') {
              continue;
            }
            if (snoozeVal && Date.now() < Number(snoozeVal)) {
              continue;
            }

            // Dispara popup para a falta mais recente
            setPendingAbsenceDate(dateStr);
            break;
          }
        }
      }
    } catch (e) {
      console.warn('Erro ao verificar faltas não justificadas:', e);
    }
  };

  const handleJustifyAbsence = () => {
    if (!pendingAbsenceDate) return;
    const date = pendingAbsenceDate;
    setPendingAbsenceDate(null);
    setActiveTab('calendario');
    setCalendarInitialDate(date);
    setCalendarAutoOpenJustif(true);
  };

  const handleSnoozeAbsence = async () => {
    if (!pendingAbsenceDate || !currentEmployee) return;
    const snoozeUntil = Date.now() + 5 * 60 * 60 * 1000; // 5 horas
    await AsyncStorage.setItem(
      `@castello:snooze_${currentEmployee.id}_${pendingAbsenceDate}`,
      String(snoozeUntil)
    );
    setPendingAbsenceDate(null);
  };

  const handleForgetAbsence = async () => {
    if (!pendingAbsenceDate || !currentEmployee) return;
    await AsyncStorage.setItem(
      `@castello:snooze_${currentEmployee.id}_${pendingAbsenceDate}`,
      'dismissed'
    );
    setPendingAbsenceDate(null);
  };

  const colors = getMobileThemeColors(isDark, company?.theme_color);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Configura notificações em segundo plano sem bloquear o arranque do ecrã inicial
      setupAlarmNotifications().catch(() => {});

      const [activeEmp, bioCreds] = await Promise.all([
        getActiveEmployee(),
        hasSavedBiometricLogin().catch(() => false),
      ]);
      setCurrentEmployee(activeEmp);
      setHasBiometricsSaved(Boolean(bioCreds));

      if (activeEmp) {
        const [loadedSites, empEntries, loadedNotifs, veh, comp] = await Promise.all([
          fetchSites(),
          fetchEmployeeTimeEntries(activeEmp.id),
          fetchCompanyNotifications(activeEmp.company_id),
          fetchAssignedVehicle(activeEmp.id, activeEmp.full_name, activeEmp.company_id),
          fetchCompanyMobile(activeEmp.company_id),
        ]);
        setSites(loadedSites);
        setEntries(empEntries);
        setNotifications(loadedNotifs);
        setAssignedVehicle(veh);
        if (comp) {
          setCompany(comp);
        }
        checkUnexcusedAbsences(activeEmp, empEntries).catch(() => {});
      } else {
        setSites([]);
      }
    } catch (err) {
      console.warn('Erro ao inicializar dados do Castello Mobile:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadEmployeeWorkspace = async (emp: EmployeeProfile) => {
    setCurrentEmployee(emp);
    const [loadedSites, empEntries, loadedNotifs, veh, comp] = await Promise.all([
      fetchSites(true),
      fetchEmployeeTimeEntries(emp.id),
      fetchCompanyNotifications(emp.company_id),
      fetchAssignedVehicle(emp.id, emp.full_name, emp.company_id),
      fetchCompanyMobile(emp.company_id),
    ]);
    setSites(loadedSites);
    setEntries(empEntries);
    setNotifications(loadedNotifs);
    setAssignedVehicle(veh);
    if (comp) {
      setCompany(comp);
    }
  };

  const handleLogin = async (email: string, code: string): Promise<boolean> => {
    const employee = await authenticateEmployee(email, code);
    if (!employee) return false;

    const savedProfile = await getBiometricLoginProfile().catch(() => null);
    if (savedProfile && savedProfile !== employee.id) await removeBiometricLogin().catch(() => {});
    setHasBiometricsSaved(savedProfile === employee.id);
    await loadEmployeeWorkspace(employee);
    return true;
  };

  const handleBiometricSetting = async (code?: string) => {
    if (code === undefined) {
      await removeBiometricLogin();
      setHasBiometricsSaved(false);
      return;
    }
    if (!currentEmployee) throw new Error('Entra novamente para ativar a biometria.');
    const email = await confirmCurrentEmployeePin(currentEmployee, code);
    setHasBiometricsSaved(false);
    await saveBiometricLogin(currentEmployee.id, email, code);
    setHasBiometricsSaved(true);
  };

  const handleBiometricLogin = async (): Promise<boolean> => {
    try {
      if (!canUseBiometricLogin()) {
        showCustomAlert(
          'Biometria indisponível',
          'Configure uma impressão digital ou Face ID nas definições do dispositivo.',
          [{ text: 'Entendido' }],
          'warning'
        );
        return false;
      }

      const credentials = await readBiometricLogin();
      if (!credentials) {
        setHasBiometricsSaved(false);
        showCustomAlert(
          'Primeiro acesso necessário',
          'Entra com o e-mail e o PIN e ativa a biometria nas Configurações.',
          [{ text: 'Entendido' }],
          'info'
        );
        return false;
      }

      const employee = await authenticateEmployee(credentials.email, credentials.code);
      if (!employee) {
        showCustomAlert(
          'Não foi possível iniciar sessão',
          'Entra com o e-mail e o PIN atual e configura novamente a biometria.',
          [{ text: 'Entendido' }],
          'warning'
        );
        return false;
      }
      if (credentials.employeeId && credentials.employeeId !== employee.id) {
        await clearActiveEmployee();
        await removeBiometricLogin();
        setHasBiometricsSaved(false);
        showCustomAlert('Acesso alterado', 'Entra com o e-mail e o PIN para voltar a ativar a biometria nas Configurações.');
        return false;
      }
      await loadEmployeeWorkspace(employee);
      return true;
    } catch (error) {
      if (error instanceof Error && /cancel(?:ed|led)/i.test(error.message)) return false;
      showCustomAlert(
        'Não foi possível entrar com biometria',
        'Tente novamente ou entre com e-mail e código.',
        [{ text: 'Entendido' }],
        'warning'
      );
      return false;
    }
  };

  const handleLogout = async () => {
    await clearActiveEmployee();
    setSettingsOpen(false);
    setNotificationsOpen(false);
    setSelectedSiteDetail(null);
    setActiveTab('inicio');
    setCurrentEmployee(null);
  };

  const handleUpdateAvatar = async (avatarUri: string) => {
    if (!currentEmployee) return;
    await updateEmployeeAvatar(currentEmployee.id, avatarUri);
    setCurrentEmployee({ ...currentEmployee, avatar_url: avatarUri });
  };

  const handleRegisterEntry = async (type: EntryType) => {
    if (!currentEmployee) return;
    try {
      await registerTimeEntry(currentEmployee.id, null, type);
      const updated = await fetchEmployeeTimeEntries(currentEmployee.id);
      setEntries(updated);
    } catch (e) {
      console.warn('Erro ao registar ponto:', e);
    }
  };

  const currentSite = sites[0] || null;

  if (loading) {
    return (
      <SafeAreaView style={[styles.loadingScreen, { backgroundColor: colors.bg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          A carregar castello...
        </Text>
      </SafeAreaView>
    );
  }

  // TELA DE LOGIN OBRIGATÓRIA SE NÃO AUTENTICADO
  if (!currentEmployee) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <LoginScreen
          onLogin={handleLogin}
          onBiometricLogin={handleBiometricLogin}
          hasBiometricsSaved={hasBiometricsSaved}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <MobilePaletteContext.Provider value={colors}>
        <MobileWorkspace
          page={activeTab} dark={isDark} name={currentEmployee.full_name}
          avatar={currentEmployee.avatar_url} companyName={company?.name} logo={company?.logo_url}
          unread={unreadNotificationsCount} onNotifications={() => setNotificationsOpen(true)}
          onNavigate={page => {
            if (page === 'obras') setSelectedSiteDetail(null);
            setActiveTab(page);
          }}
        >
          {activeTab === 'inicio' && (
            <HomeScreen
              employee={currentEmployee}
              currentSite={currentSite}
              entries={entries}
              onRegisterEntry={handleRegisterEntry}
              theme={theme}
            />
          )}
          {activeTab === 'obras' && (
            selectedSiteDetail ? (
              <SiteDetailScreen
                site={selectedSiteDetail}
                employee={currentEmployee}
                theme={theme}
                onBack={() => setSelectedSiteDetail(null)}
              />
            ) : (
              <ObrasScreen
                sites={sites}
                theme={theme}
                onSelectSite={(site) => setSelectedSiteDetail(site)}
              />
            )
          )}
          {activeTab === 'calendario' && (
            <CalendarScreen
              entries={entries}
              employee={currentEmployee}
              theme={theme}
              initialDate={calendarInitialDate}
              autoOpenJustification={calendarAutoOpenJustif}
              onEntryAdded={(newEntry) => setEntries((prev) => [...prev, newEntry])}
            />
          )}
          {activeTab === 'carrinha' && currentEmployee && (
            <VehicleScreen
              employee={currentEmployee}
              theme={theme}
            />
          )}
          {activeTab === 'perfil' && (
            <ProfileScreen
              employee={currentEmployee}
              currentSite={currentSite}
              entries={entries}
              theme={theme}
              onToggleTheme={toggleTheme}
              onLogout={handleLogout}
              onUpdateAvatar={handleUpdateAvatar}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </MobileWorkspace>

        {/* Modal / Página de Configurações */}
        <SettingsModal
          visible={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          employee={currentEmployee}
          theme={theme}
          onToggleTheme={toggleTheme}
          onRefreshData={loadData}
          biometricEnabled={hasBiometricsSaved}
          onBiometricSetting={handleBiometricSetting}
          onLogout={handleLogout}
          onUpdateAvatar={handleUpdateAvatar}
        />

        {/* Modal Tela de Notificações da Empresa */}
        <Modal
          visible={notificationsOpen}
          animationType="slide"
          onRequestClose={() => setNotificationsOpen(false)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <NotificationsScreen
              notifications={notifications}
              theme={theme}
              onBack={() => setNotificationsOpen(false)}
              onNotificationRead={async (id) => {
                await markNotificationAsRead(id);
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
                );
              }}
            />
          </SafeAreaView>
        </Modal>

        {/* POPUP DE LEMBRETE DE JUSTIFICATIVA DE FALTA */}
        <Modal
          visible={Boolean(pendingAbsenceDate)}
          transparent
          animationType="fade"
          onRequestClose={handleSnoozeAbsence}
        >
          <View style={styles.popupBackdrop}>
            <View
              style={[
                styles.popupCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.popupHeaderRow}>
                <View style={[styles.popupIconCircle, { backgroundColor: 'rgba(220, 38, 38, 0.15)' }]}>
                  <Ionicons name="alert-circle" size={24} color="#DC2626" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.popupTitle, { color: colors.textMain }]}>
                    Falta Pendente de Justificativa
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    Aviso do Sistema Castello
                  </Text>
                </View>
              </View>

              <Text style={[styles.popupMessage, { color: colors.textMain }]}>
                Identificámos que não houve registo de ponto no dia{' '}
                <Text style={{ fontWeight: '800', color: colors.primary }}>
                  {pendingAbsenceDate ? pendingAbsenceDate.split('-').reverse().join('/') : ''}
                </Text>
                . Por favor, submeta a sua justificativa escrita e comprovativos pelo aplicativo.
              </Text>

              <View style={styles.popupActionsCol}>
                {/* Opção 1: Justificar (leva à tela de justificativa da falta) */}
                <TouchableOpacity
                  style={[styles.btnPopupPrimary, { backgroundColor: colors.action }]}
                  onPress={handleJustifyAbsence}
                  activeOpacity={0.8}
                >
                  <Ionicons name="document-text-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.btnPopupPrimaryText}>Justificar</Text>
                </TouchableOpacity>

                {/* Opção 2: Lembre-me mais tarde (reaparece após 5h) */}
                <TouchableOpacity
                  style={[styles.btnPopupSecondary, { borderColor: colors.border, backgroundColor: colors.cardSubtle }]}
                  onPress={handleSnoozeAbsence}
                  activeOpacity={0.7}
                >
                  <Ionicons name="time-outline" size={16} color={colors.textMain} />
                  <Text style={[styles.btnPopupSecondaryText, { color: colors.textMain }]}>
                    Lembre-me Mais Tarde
                  </Text>
                </TouchableOpacity>

                {/* Opção 3: Esquecer (não exibe mais o popup para esta falta) */}
                <TouchableOpacity
                  style={styles.btnPopupDismiss}
                  onPress={handleForgetAbsence}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.btnPopupDismissText, { color: colors.textMuted }]}>
                    Esquecer
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </MobilePaletteContext.Provider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
  },
  popupBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popupCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
  },
  popupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  popupIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  popupMessage: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 20,
  },
  popupActionsCol: {
    gap: 10,
  },
  btnPopupPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  btnPopupPrimaryText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  btnPopupSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  btnPopupSecondaryText: {
    fontWeight: '600',
    fontSize: 13,
  },
  btnPopupDismiss: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  btnPopupDismissText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
