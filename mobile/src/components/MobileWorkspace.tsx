import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMobilePalette } from '../theme/MobilePalette';

const pages = [
  { id: 'inicio', title: 'Início', icon: 'grid-outline' },
  { id: 'obras', title: 'Obras', icon: 'business-outline' },
  { id: 'calendario', title: 'Calendário', icon: 'calendar-outline' },
  { id: 'carrinha', title: 'Carrinha', icon: 'car-outline' },
  { id: 'perfil', title: 'Perfil', icon: 'person-outline' },
] as const;
export type MobilePage = typeof pages[number]['id'];

interface WorkspaceProps {
  page: MobilePage;
  onNavigate: (page: MobilePage) => void;
  companyName?: string;
  logo?: string | null;
  name: string;
  avatar?: string | null;
  dark: boolean;
  unread: number;
  onNotifications: () => void;
  children: ReactNode;
}

export function MobileWorkspace({
  page, onNavigate, companyName, logo, name, avatar, dark, unread,
  onNotifications, children,
}: WorkspaceProps) {
  const palette = useMobilePalette(dark);
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const [brokenAvatar, setBrokenAvatar] = useState<string | null>(null);
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const shortName = parts.length > 1 ? parts[0] + ' ' + parts[parts.length - 1] : parts[0] || 'Colaborador';
  const initials = parts.slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'C';
  const hour = new Date().getHours();
  const greeting = hour >= 5 && hour < 12 ? 'Bom dia,' : hour >= 12 && hour < 18 ? 'Boa tarde,' : 'Boa noite,';
  const line = { borderColor: palette.border };
  const displayLogo = logo && logo !== brokenLogo;
  const brand = <Image
    source={displayLogo ? { uri: logo } : require('../../assets/brand-icon.png')}
    style={styles.logo} resizeMode="contain" onError={() => { if (logo) setBrokenLogo(logo); }}
  />;
  const nav = pages.map(item => {
    const active = page === item.id;
    const color = active ? palette.primary : palette.textMuted;
    return <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: active }}
      accessibilityLabel={item.title} onPress={() => onNavigate(item.id)}
      style={({ pressed }) => [styles.navItem, wide ? styles.railItem : styles.tabItem,
        active && { backgroundColor: palette.primarySubtle, borderColor: palette.primaryBorder },
        pressed && { opacity: 0.72 }]}>
      <Ionicons name={item.icon} size={20} color={color} />
      <Text style={[styles.navLabel, !wide && styles.tabLabel, { color }]} numberOfLines={1}>{item.title}</Text>
    </Pressable>;
  });

  return <View style={styles.layout}>
    {wide && <View style={[styles.rail, line, { backgroundColor: palette.card }]}>
      <View style={[styles.brand, line]}>
        {brand}
        <Text style={[styles.company, { color: palette.textMain }]} numberOfLines={1}>{companyName || 'Castello'}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.railLinks}>{nav}</ScrollView>
    </View>}
    <View style={styles.workspace}>
      <View style={[styles.topbar, line, { backgroundColor: palette.card }]}>
        <View style={styles.userInfo}>
          {avatar && avatar !== brokenAvatar
            ? <Image source={{ uri: avatar }} style={styles.avatar} onError={() => setBrokenAvatar(avatar)} />
            : <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: palette.action }]}>
                <Text style={styles.initials}>{initials}</Text>
              </View>}
          <View style={styles.userText}>
            <Text style={[styles.greeting, { color: palette.textMuted }]}>{greeting}</Text>
            <Text style={[styles.userName, { color: palette.textMain }]} numberOfLines={1}>{shortName}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <View style={[styles.companyLogo, line]}>{brand}</View>
          <Pressable accessibilityRole="button"
            accessibilityLabel={unread ? 'Notificações por ler' : 'Notificações'}
            onPress={onNotifications} style={[styles.bell, line]}>
            <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={22}
              color={unread ? palette.primary : palette.textMain} />
            {unread > 0 && <View style={[styles.badge, { backgroundColor: palette.primary }]} />}
          </Pressable>
        </View>
      </View>
      <View style={styles.content}>{children}</View>
      {!wide && <View style={[styles.tabs, line, { backgroundColor: palette.card }]}>{nav}</View>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  layout: { flex: 1, flexDirection: 'row' },
  workspace: { flex: 1, minWidth: 0 },
  content: { flex: 1, width: '100%', maxWidth: 1120, alignSelf: 'center' },
  rail: { width: 194, borderEndWidth: 1 },
  brand: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, borderBottomWidth: 1 },
  logo: { width: 32, height: 32, borderRadius: 7 },
  company: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '700' },
  railLinks: { padding: 10, gap: 4 },
  navItem: { alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: 'transparent' },
  railItem: { minHeight: 46, flexDirection: 'row', justifyContent: 'flex-start', paddingHorizontal: 10, gap: 9 },
  navLabel: { fontSize: 14, fontWeight: '600', minWidth: 0 },
  tabLabel: { fontSize: 10 },
  tabs: { flexDirection: 'row', padding: 5, gap: 3, borderTopWidth: 1 },
  tabItem: { minHeight: 49, minWidth: 0, flex: 1, gap: 3 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  userInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, gap: 12, marginEnd: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  userText: { flex: 1, minWidth: 0 },
  greeting: { fontSize: 12, fontWeight: '500' },
  userName: { fontSize: 16, fontWeight: '700', letterSpacing: -0.3, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  companyLogo: { width: 36, height: 36, borderRadius: 8, overflow: 'hidden', borderWidth: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  bell: { width: 40, height: 40, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  badge: { position: 'absolute', right: 8, top: 7, width: 8, height: 8, borderRadius: 4 },
});
