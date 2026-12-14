import { useMobilePalette } from '../theme/MobilePalette';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ConstructionSite, EmployeeProfile, TimeEntry } from '../types';
import { calculateMonthlySummaries } from '../utils/timeCalculations';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { PrivacyPolicyScreen } from './PrivacyPolicyScreen';
import { TermsOfServiceScreen } from './TermsOfServiceScreen';

interface ProfileScreenProps {
  employee: EmployeeProfile;
  currentSite: ConstructionSite | null;
  entries: TimeEntry[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onUpdateAvatar: (avatarUri: string) => Promise<void>;
  onOpenSettings?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  employee,
  currentSite,
  entries,
  theme,
  onToggleTheme,
  onLogout,
  onUpdateAvatar,
  onOpenSettings,
}) => {
  const isDark = theme === 'dark';
  const colors = useMobilePalette(isDark);

  const { uploading, openPhotoOptions } = useProfilePhoto(onUpdateAvatar);
  const [privacyVisible, setPrivacyVisible] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);

  const now = new Date();
  const stats = calculateMonthlySummaries(entries, now.getFullYear(), now.getMonth());
  const earnedEuro = ((stats.totalMinutes / 60) * (employee.hourly_rate || 0)).toFixed(2);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Card Perfil Flat com Foto Própria */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          style={styles.avatarTouchable}
          activeOpacity={0.8}
          disabled={uploading}
          onPress={openPhotoOptions}
        >
          {employee.avatar_url ? (
            <Image
              source={{ uri: employee.avatar_url }}
              style={styles.avatarImage}
            />
          ) : (
            <View style={styles.avatarFlat}>
              <Text style={styles.avatarFlatText}>
                {employee.full_name
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </Text>
            </View>
          )}

          <View style={styles.cameraIconPill}>
            {uploading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="camera" size={14} color="#FFFFFF" />
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.btnUploadText}
          disabled={uploading}
          onPress={openPhotoOptions}
        >
          <Ionicons name="cloud-upload-outline" size={15} color="#2563EB" />
          <Text style={{ color: '#2563EB', fontSize: 13, fontWeight: '600' }}>
            {uploading ? 'A enviar a foto…' : 'Alterar Foto de Perfil'}
          </Text>
        </TouchableOpacity>

        <Text style={[styles.name, { color: colors.textMain }]}>
          {employee.full_name}
        </Text>
        <Text style={[styles.job, { color: colors.primary }]}>
          {employee.job_title}
        </Text>

        <View style={[styles.infoList, { borderTopColor: colors.border }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              E-mail:
            </Text>
            <Text style={[styles.infoVal, { color: colors.textMain }]}>
              {employee.email}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              Taxa / Hora:
            </Text>
            <Text style={[styles.infoVal, { color: colors.textMain }]}>
              {Number(employee.hourly_rate).toFixed(2)} €/h
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              Admissão:
            </Text>
            <Text style={[styles.infoVal, { color: '#10B981', fontWeight: '700' }]}>
              {employee.admission_date
                ? employee.admission_date.split('-').reverse().join('/')
                : employee.created_at
                ? employee.created_at.slice(0, 10).split('-').reverse().join('/')
                : '-'}
            </Text>
          </View>
        </View>
      </View>

      {/* Resumo do Mês em Euros */}
      <View
        style={[
          styles.kpiRow,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.kpiBox}>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
            Horas Mês
          </Text>
          <Text style={[styles.kpiVal, { color: colors.textMain }]}>
            {stats.totalFormatted}
          </Text>
        </View>

        <View
          style={[
            styles.kpiBox,
            { borderLeftWidth: 1, borderLeftColor: colors.border },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
            Previsão (€)
          </Text>
          <Text style={[styles.kpiVal, { color: colors.primary }]}>
            € {earnedEuro}
          </Text>
        </View>
      </View>

      {/* Botão de Configurações do Aplicativo */}
      {onOpenSettings && (
        <TouchableOpacity
          style={[
            styles.actionButton,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={onOpenSettings}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="settings-outline" size={18} color={colors.textMain} />
            <Text style={[styles.actionButtonText, { color: colors.textMain }]}>
              Configurações
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      )}

      {/* Alternância de Tema Claro / Escuro */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={onToggleTheme}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons
            name={isDark ? 'sunny-outline' : 'moon-outline'}
            size={18}
            color={colors.textMain}
          />
          <Text style={[styles.actionButtonText, { color: colors.textMain }]}>
            Modo {isDark ? 'Claro' : 'Escuro'}
          </Text>
        </View>
        <Text style={{ fontSize: 12, color: colors.textMuted }}>
          {isDark ? 'Ativar Claro' : 'Ativar Escuro'}
        </Text>
      </TouchableOpacity>

      {/* Política de Privacidade */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={() => setPrivacyVisible(true)}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.textMain} />
          <Text style={[styles.actionButtonText, { color: colors.textMain }]}>
            Política de Privacidade
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </TouchableOpacity>

      {/* Termos de Serviço */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={() => setTermsVisible(true)}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="document-text-outline" size={18} color={colors.textMain} />
          <Text style={[styles.actionButtonText, { color: colors.textMain }]}>
            Termos de Serviço
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </TouchableOpacity>

      {/* Terminar Sessão */}
      <TouchableOpacity
        style={[styles.btnLogout, { borderColor: colors.border }]}
        onPress={onLogout}
      >
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 13 }}>
          Terminar Sessão
        </Text>
      </TouchableOpacity>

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

    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarTouchable: {
    position: 'relative',
    marginBottom: 10,
  },
  avatarImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    borderColor: '#2563EB',
  },
  avatarFlat: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFlatText: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
  },
  cameraIconPill: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#2563EB',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  btnUploadText: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
    marginBottom: 14,
  },
  name: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  job: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  infoList: {
    width: '100%',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoLabel: {
    fontSize: 13,
  },
  infoVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  kpiRow: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  kpiBox: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
  },
  kpiLabel: {
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  btnLogout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 10,
  },
});
