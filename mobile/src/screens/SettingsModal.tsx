import Constants from 'expo-constants';
import { useMobilePalette } from '../theme/MobilePalette';
import { showCustomAlert, showCustomConfirm } from '../context/DialogContext';
import React, { useEffect, useState } from 'react';
import { PinInput } from '../components/PinInput';
import { canUseBiometricLogin } from '../lib/biometricLogin';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmployeeProfile } from '../types';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { PrivacyPolicyScreen } from './PrivacyPolicyScreen';
import { TermsOfServiceScreen } from './TermsOfServiceScreen';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  employee: EmployeeProfile;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onRefreshData: () => Promise<void>;
  biometricEnabled: boolean;
  onBiometricSetting: (pin?: string) => Promise<void>;
  onLogout: () => void;
  onUpdateAvatar?: (avatarUri: string) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  employee,
  theme,
  onToggleTheme,
  onRefreshData,
  biometricEnabled,
  onBiometricSetting,
  onLogout,
  onUpdateAvatar,
}) => {
  const isDark = theme === 'dark';
  const colors = useMobilePalette(isDark);

  const [refreshing, setRefreshing] = useState(false);
  const { uploading: uploadingAvatar, openPhotoOptions } = useProfilePhoto(onUpdateAvatar);
  const [privacyVisible, setPrivacyVisible] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);
  const [editingBiometric, setEditingBiometric] = useState(false);
  const [biometricPin, setBiometricPin] = useState('');
  const [biometricError, setBiometricError] = useState('');
  const [savingBiometric, setSavingBiometric] = useState(false);

  useEffect(() => {
    if (!visible) {
      setEditingBiometric(false);
      setBiometricPin('');
      setBiometricError('');
    }
  }, [visible]);

  async function changeBiometric(pin?: string) {
    if (savingBiometric) return;
    setSavingBiometric(true);
    setBiometricError('');
    try {
      await onBiometricSetting(pin);
      setEditingBiometric(false);
      setBiometricPin('');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setBiometricError(/cancel(?:ed|led)/i.test(message)
        ? 'A confirmação biométrica foi cancelada.'
        : message || 'Não foi possível guardar a configuração biométrica.');
    } finally {
      setSavingBiometric(false);
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshData();
      showCustomAlert('Sucesso', 'Dados sincronizados com o servidor.');
    } catch {
      showCustomAlert('Aviso', 'Não foi possível sincronizar os dados neste momento.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleConfirmLogout = () => {
    showCustomAlert(
      'Terminar Sessão',
      'Deseja realmente sair da sua conta castello?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: () => {
            onClose();
            onLogout();
          },
        },
      ]
    );
  };

  // Iniciais do nome para caso não tenha foto
  const initials = employee.full_name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {/* Barra de Topo do Modal de Configurações */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.card, borderBottomColor: colors.border },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="settings-sharp" size={20} color={colors.primary} />
            <Text style={[styles.headerTitle, { color: colors.textMain }]}>
              Configurações
            </Text>
          </View>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color={colors.textMain} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Card do Utilizador */}
          <View
            style={[
              styles.userCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              onPress={openPhotoOptions}
              disabled={uploadingAvatar}
              activeOpacity={0.7}
              style={{ position: 'relative' }}
            >
              {employee.avatar_url ? (
                <Image source={{ uri: employee.avatar_url }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarFallback, { backgroundColor: colors.action }]}>
                  <Text style={styles.avatarFallbackText}>{initials}</Text>
                </View>
              )}
              <View
                style={{
                  position: 'absolute',
                  bottom: -2,
                  right: -2,
                  backgroundColor: colors.action,
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 2,
                  borderColor: colors.card,
                }}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size={10} color="#FFFFFF" />
                ) : (
                  <Ionicons name="camera" size={10} color="#FFFFFF" />
                )}
              </View>
            </TouchableOpacity>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.userName, { color: colors.textMain }]} numberOfLines={1}>
                {employee.full_name}
              </Text>
              <Text style={[styles.userJob, { color: colors.primary }]} numberOfLines={1}>
                {employee.job_title}
              </Text>
              <Text style={[styles.userEmail, { color: colors.textMuted }]} numberOfLines={1}>
                {employee.email}
              </Text>
            </View>
          </View>

          {/* Secção: Aparência e Preferências */}
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            APARÊNCIA E SISTEMA
          </Text>

          <View
            style={[
              styles.settingsGroup,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {/* Alternar Tema */}
            <View style={styles.settingRow}>
              <View style={styles.settingIconLabel}>
                <View style={[styles.iconWrap, { backgroundColor: colors.cardSubtle }]}>
                  <Ionicons
                    name={isDark ? 'moon' : 'sunny'}
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View>
                  <Text style={[styles.settingLabel, { color: colors.textMain }]}>
                    Modo Escuro
                  </Text>
                  <Text style={[styles.settingSub, { color: colors.textMuted }]}>
                    {isDark ? 'Ativado (Tema Escuro)' : 'Desativado (Tema Claro)'}
                  </Text>
                </View>
              </View>
              <Switch
                value={isDark}
                onValueChange={onToggleTheme}
                trackColor={{ false: '#94A3B8', true: '#2563EB' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Sincronização Manual */}
            <TouchableOpacity
              style={styles.settingRow}
              onPress={handleRefresh}
              disabled={refreshing}
            >
              <View style={styles.settingIconLabel}>
                <View style={[styles.iconWrap, { backgroundColor: colors.cardSubtle }]}>
                  {refreshing ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons name="sync-outline" size={18} color={colors.primary} />
                  )}
                </View>
                <View>
                  <Text style={[styles.settingLabel, { color: colors.textMain }]}>
                    Sincronizar Dados
                  </Text>
                  <Text style={[styles.settingSub, { color: colors.textMuted }]}>
                    Atualizar picagens e obras com o servidor
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>SEGURANÇA</Text>
          <View style={[styles.settingsGroup, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.settingRow}>
              <View style={[styles.settingIconLabel, styles.biometricIdentity]}>
                <View style={[styles.iconWrap, { backgroundColor: colors.cardSubtle }]}>
                  <Ionicons name="finger-print-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.biometricIdentity}>
                  <Text style={[styles.settingLabel, { color: colors.textMain }]}>Biometria</Text>
                  <Text style={[styles.settingSub, { color: colors.textMuted }]}>
                    {biometricEnabled ? 'Ativa neste dispositivo' : 'Inicia sessão com impressão digital ou Face ID'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity accessibilityRole="button"
                accessibilityLabel={biometricEnabled ? 'Desativar biometria' : 'Ativar biometria'}
                disabled={savingBiometric || editingBiometric}
                onPress={() => {
                  setBiometricError('');
                  if (biometricEnabled) void changeBiometric();
                  else if (canUseBiometricLogin()) setEditingBiometric(true);
                  else setBiometricError('Configura a impressão digital ou o Face ID neste dispositivo.');
                }} style={[styles.biometricAction, { backgroundColor: colors.primarySubtle }]}>
                <Text style={[styles.biometricActionText, { color: colors.primary }]}>{biometricEnabled ? 'Desativar' : 'Ativar'}</Text>
              </TouchableOpacity>
            </View>

            {editingBiometric && <View style={[styles.biometricForm, { borderTopColor: colors.border }]}>
              <Text style={[styles.settingLabel, { color: colors.textMain }]}>Confirma o teu PIN para ativar a biometria</Text>
              <PinInput dark={isDark} value={biometricPin} disabled={savingBiometric} onChangeText={setBiometricPin} />
              <View style={styles.biometricActions}>
                <TouchableOpacity accessibilityRole="button" disabled={savingBiometric}
                  style={styles.biometricAction} onPress={() => {
                    setEditingBiometric(false);
                    setBiometricPin('');
                    setBiometricError('');
                  }}>
                  <Text style={[styles.biometricActionText, { color: colors.textMuted }]}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" disabled={savingBiometric || !biometricPin}
                  style={[styles.biometricAction, { backgroundColor: colors.action, opacity: biometricPin ? 1 : 0.6 }]}
                  onPress={() => void changeBiometric(biometricPin)}>
                  <Text style={[styles.biometricActionText, { color: '#FFFFFF' }]}>
                    {savingBiometric ? 'A confirmar…' : 'Confirmar PIN'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>}

            {!!biometricError && <Text accessibilityLiveRegion="polite" style={[styles.biometricError, { color: colors.danger }]}>
              {biometricError}
            </Text>}
          </View>

          {/* Secção: Informações do Aplicativo */}
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            SOBRE O SISTEMA
          </Text>

          <View
            style={[
              styles.settingsGroup,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.settingRow}>
              <Text style={[styles.settingLabel, { color: colors.textMain }]}>
                Aplicação
              </Text>
              <Text style={{ fontSize: 13, color: colors.textMuted, fontWeight: '600' }}>
                Castelo Mobile
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.settingRow}>
              <Text style={[styles.settingLabel, { color: colors.textMain }]}>
                Versão
              </Text>
              <Text style={{ fontSize: 13, color: colors.textMuted }}>
                {Constants.expoConfig?.version ?? '—'}
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => setPrivacyVisible(true)}
            >
              <View style={styles.settingIconLabel}>
                <View style={[styles.iconWrap, { backgroundColor: colors.cardSubtle }]}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                </View>
                <View>
                  <Text style={[styles.settingLabel, { color: colors.textMain }]}>
                    Política de Privacidade
                  </Text>
                  <Text style={[styles.settingSub, { color: colors.textMuted }]}>
                    Proteção de dados e RGPD / LGPD
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => setTermsVisible(true)}
            >
              <View style={styles.settingIconLabel}>
                <View style={[styles.iconWrap, { backgroundColor: colors.cardSubtle }]}>
                  <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                </View>
                <View>
                  <Text style={[styles.settingLabel, { color: colors.textMain }]}>
                    Termos de Serviço
                  </Text>
                  <Text style={[styles.settingSub, { color: colors.textMuted }]}>
                    Condições gerais de uso do sistema
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <PrivacyPolicyScreen
            visible={privacyVisible}
            onClose={() => setPrivacyVisible(false)}
            onOpenTerms={() => {
              setPrivacyVisible(false);
              setTermsVisible(true);
            }}
            theme={theme}
          />

          <TermsOfServiceScreen
            visible={termsVisible}
            onClose={() => setTermsVisible(false)}
            onOpenPrivacy={() => {
              setTermsVisible(false);
              setPrivacyVisible(true);
            }}
            theme={theme}
          />

          {/* Botão Sair da Conta */}
          <TouchableOpacity
            style={[
              styles.logoutButton,
              { backgroundColor: colors.dangerSubtle, borderColor: colors.danger },
            ]}
            onPress={handleConfirmLogout}
          >
            <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            <Text style={[styles.logoutText, { color: colors.danger }]}>
              Terminar Sessão
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  biometricIdentity: { flex: 1, minWidth: 0 },
  biometricAction: { paddingHorizontal: 10, borderRadius: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  biometricActionText: { fontSize: 13, fontWeight: '700' },
  biometricForm: { borderTopWidth: 1, gap: 10, padding: 14 },
  biometricActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  biometricError: { paddingHorizontal: 14, paddingBottom: 12, fontSize: 13 },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 6,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 24,
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
  },
  userJob: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  userEmail: {
    fontSize: 11,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  settingsGroup: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 20,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  settingIconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  settingSub: {
    fontSize: 11,
    marginTop: 2,
  },
  divider: {
    height: 1,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 10,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

