import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMobilePalette } from '../theme/MobilePalette';

interface PinInputProps {
  value: string;
  onChangeText: (pin: string) => void;
  disabled?: boolean;
  dark?: boolean;
}

export function PinInput({ value, onChangeText, disabled = false, dark = false }: PinInputProps) {
  const [visible, setVisible] = useState(false);
  const colors = useMobilePalette(dark);

  return <View style={[styles.field, { borderColor: colors.border, backgroundColor: colors.cardSubtle }]}>
    <TextInput style={[styles.input, { color: colors.textMain }]}
      accessibilityLabel="Código PIN" placeholder="Introduz o código PIN" placeholderTextColor={colors.textMuted}
      keyboardType="number-pad" autoCorrect={false} autoCapitalize="none" secureTextEntry={!visible}
      editable={!disabled} value={value} onChangeText={text => onChangeText(text.replace(/\D/g, ''))} />
    <Pressable style={styles.eye} accessibilityRole="button"
      accessibilityLabel={visible ? 'Ocultar PIN' : 'Mostrar PIN'} disabled={disabled}
      onPress={() => setVisible(previous => !previous)}>
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.textMuted} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  field: { minHeight: 46, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingStart: 14, paddingVertical: 8, fontSize: 14 },
  eye: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
