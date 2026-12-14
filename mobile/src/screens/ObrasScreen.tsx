import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ConstructionSite, SiteStatus } from '../types';
import { useMobilePalette } from '../theme/MobilePalette';

interface ObrasScreenProps {
  sites: ConstructionSite[];
  theme: 'light' | 'dark';
  onSelectSite?: (site: ConstructionSite) => void;
}

const filters = [
  { id: 'todas', label: 'Todas' },
  { id: 'ativa', label: 'Ativas' },
  { id: 'pausada', label: 'Pausadas' },
  { id: 'concluida', label: 'Concluídas' },
] as const;

export function ObrasScreen({ sites, theme, onSelectSite }: ObrasScreenProps) {
  const palette = useMobilePalette(theme === 'dark');
  const [filter, setFilter] = useState<'todas' | SiteStatus>('todas');
  const visible = filter === 'todas' ? sites : sites.filter(site => site.status === filter);
  const surface = { backgroundColor: palette.card, borderColor: palette.border };
  const status = {
    ativa: { label: 'Ativa', color: palette.success, background: palette.successSubtle },
    pausada: { label: 'Pausada', color: palette.warning, background: palette.warningSubtle },
    concluida: { label: 'Concluída', color: palette.primary, background: palette.primarySubtle },
  };

  return <FlatList
    data={visible} keyExtractor={site => site.id}
    style={{ backgroundColor: palette.bg }} contentContainerStyle={styles.content}
    ListHeaderComponent={<>
      <View style={[styles.summary, surface]}>
        <View style={[styles.iconBox, { backgroundColor: palette.primarySubtle }]}>
          <Ionicons name="business-outline" size={20} color={palette.primary} />
        </View>
        <View style={styles.main}>
          <Text style={[styles.summaryLabel, { color: palette.textMuted }]}>Obras da empresa</Text>
          <Text style={[styles.count, { color: palette.textMain }]}>{sites.length}</Text>
        </View>
        <Text style={[styles.summaryLabel, { color: palette.textMuted }]}>
          {sites.filter(site => site.status === 'ativa').length} em atividade
        </Text>
      </View>
      <View style={[styles.filters, surface]}>
        {filters.map(item => {
          const selected = filter === item.id;
          return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected }}
            onPress={() => setFilter(item.id)}
            style={[styles.filter, selected && { backgroundColor: palette.primarySubtle, borderColor: palette.primaryBorder }]}>
            <Text style={[styles.filterLabel, { color: selected ? palette.primary : palette.textMuted }]}>{item.label}</Text>
          </Pressable>;
        })}
      </View>
    </>}
    ListEmptyComponent={<View style={[styles.empty, surface]}>
      <Ionicons name="folder-open-outline" size={25} color={palette.textMuted} />
      <Text style={[styles.summaryLabel, { color: palette.textMuted, textAlign: 'center' }]}>
        {sites.length ? 'Não há obras neste estado.' : 'Ainda não há obras registadas.'}
      </Text>
    </View>}
    renderItem={({ item: site }) => {
      const currentStatus = status[site.status] ?? { label: site.status, color: palette.textMuted, background: palette.cardSubtle };
      return <Pressable accessibilityRole="button" onPress={() => onSelectSite?.(site)}
        style={({ pressed }) => [styles.row, surface, pressed && { opacity: 0.75 }]}>
        <View style={styles.rowHeading}>
          <View style={[styles.iconBox, { backgroundColor: palette.cardSubtle }]}>
            <Ionicons name="business-outline" size={18} color={palette.primary} />
          </View>
          <View style={styles.main}>
            <Text style={[styles.name, { color: palette.textMain }]}>{site.name}</Text>
            {site.share_code && <Text style={[styles.detail, { color: palette.textMuted }]}>{site.share_code}</Text>}
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </View>
        <View style={styles.details}>
          {site.address && <Text style={[styles.detail, { color: palette.textMuted }]}>{site.address}</Text>}
          {site.manager_name && <Text style={[styles.detail, { color: palette.textMuted }]}>Encarregado: {site.manager_name}</Text>}
          {site.description && <Text style={[styles.detail, { color: palette.textMuted }]} numberOfLines={2}>{site.description}</Text>}
          <Text style={[styles.status, { color: currentStatus.color, backgroundColor: currentStatus.background }]}>{currentStatus.label}</Text>
        </View>
      </Pressable>;
    }}
  />;
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 28 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12 },
  iconBox: { width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minWidth: 0 },
  summaryLabel: { fontSize: 13, fontWeight: '500' },
  count: { fontSize: 26, fontWeight: '700' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 5, borderWidth: 1, borderRadius: 12, marginBottom: 12 },
  filter: { flexGrow: 1, minHeight: 44, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: 'transparent' },
  filterLabel: { fontSize: 12, fontWeight: '600' },
  row: { borderWidth: 1, borderRadius: 12, padding: 13, marginBottom: 8, gap: 9 },
  rowHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 16, fontWeight: '700' },
  details: { gap: 5, paddingStart: 48 },
  detail: { fontSize: 12, lineHeight: 17 },
  status: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 3, fontSize: 11, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, padding: 22 },
});
