import { getMobileThemeColors } from '../theme/designTokens';
import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type MobileDialogType = 'info' | 'success' | 'warning' | 'danger' | 'confirm';

export interface MobileDialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface MobileDialogOptions {
  title: string;
  message: string;
  type?: MobileDialogType;
  buttons?: MobileDialogButton[];
}

interface DialogContextType {
  showAlert: (title: string, message: string, buttons?: MobileDialogButton[], type?: MobileDialogType) => void;
  showConfirm: (
    title: string,
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    confirmText?: string,
    cancelText?: string,
    type?: MobileDialogType
  ) => void;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

// Globais para permitir chamada mesmo fora de componentes React ou em helpers
let globalAlertHandler: ((title: string, message: string, buttons?: MobileDialogButton[], type?: MobileDialogType) => void) | null = null;

export function showCustomAlert(
  title: string,
  message: string,
  buttons?: MobileDialogButton[],
  type: MobileDialogType = 'info'
) {
  if (globalAlertHandler) {
    globalAlertHandler(title, message, buttons, type);
  }
}

export function showCustomConfirm(
  title: string,
  message: string,
  onConfirm: () => void,
  onCancel?: () => void,
  confirmText: string = 'Confirmar',
  cancelText: string = 'Cancelar',
  type: MobileDialogType = 'confirm'
) {
  showCustomAlert(
    title,
    message,
    [
      { text: cancelText, style: 'cancel', onPress: onCancel },
      { text: confirmText, style: type === 'danger' ? 'destructive' : 'default', onPress: onConfirm },
    ],
    type
  );
}

interface DialogState {
  visible: boolean;
  title: string;
  message: string;
  type: MobileDialogType;
  buttons: MobileDialogButton[];
}

export function DialogProvider({ children, isDark = true }: { children: ReactNode; isDark?: boolean }) {
  const [dialogState, setDialogState] = useState<DialogState>({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    buttons: [{ text: 'OK' }],
  });

  const showAlert = useCallback(
    (title: string, message: string, buttons?: MobileDialogButton[], type: MobileDialogType = 'info') => {
      setDialogState({
        visible: true,
        title,
        message,
        type,
        buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }],
      });
    },
    []
  );

  const showConfirm = useCallback(
    (
      title: string,
      message: string,
      onConfirm: () => void,
      onCancel?: () => void,
      confirmText: string = 'Confirmar',
      cancelText: string = 'Cancelar',
      type: MobileDialogType = 'confirm'
    ) => {
      showAlert(
        title,
        message,
        [
          { text: cancelText, style: 'cancel', onPress: onCancel },
          { text: confirmText, style: type === 'danger' ? 'destructive' : 'default', onPress: onConfirm },
        ],
        type
      );
    },
    [showAlert]
  );

  useEffect(() => {
    globalAlertHandler = showAlert;
    return () => {
      globalAlertHandler = null;
    };
  }, [showAlert]);

  const handleClose = (button?: MobileDialogButton) => {
    setDialogState((prev) => ({ ...prev, visible: false }));
    if (button?.onPress) {
      setTimeout(() => button.onPress!(), 50);
    }
  };

  const palette = getMobileThemeColors(isDark);
  const { width, fontScale } = useWindowDimensions();
  const stackActions = dialogState.buttons.length > 2 || width < 360 || fontScale > 1.15;
  const getIconData = () => {
    switch (dialogState.type) {
      case 'success':
        return { name: 'checkmark-circle-outline' as const, color: palette.success, bg: palette.successSubtle };
      case 'warning':
        return { name: 'alert-circle-outline' as const, color: palette.warning, bg: palette.warningSubtle };
      case 'danger':
        return { name: 'trash-outline' as const, color: palette.danger, bg: palette.dangerSubtle };
      default:
        return { name: 'information-circle-outline' as const, color: palette.primary, bg: palette.primarySubtle };
    }
  };

  const iconData = getIconData();

  return (
    <DialogContext.Provider value={{ showAlert, showConfirm }}>
      {children}

      <Modal visible={dialogState.visible} transparent animationType="fade" onRequestClose={() => handleClose()}>
        <View style={styles.backdrop}>
          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <ScrollView style={styles.scroll} bounces={false} keyboardShouldPersistTaps="handled">
              {/* Ícone e Título */}
              <View style={styles.headerRow}>
                <View style={[styles.iconCircle, { backgroundColor: iconData.bg }]}>
                  <Ionicons name={iconData.name} size={24} color={iconData.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: palette.textMain }]}>
                    {dialogState.title}
                  </Text>
                </View>
              </View>

              {/* Mensagem */}
              <Text style={[styles.message, { color: palette.textMuted }]}>
                {dialogState.message}
              </Text>

              {/* Botões de Ação */}
              <View style={[styles.actionsRow, stackActions && styles.actionsStack]}>
                {dialogState.buttons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';

                  let btnBg = palette.action;
                  let textColor = '#FFFFFF';

                  if (isCancel) {
                    btnBg = palette.cardSubtle;
                    textColor = palette.textMain;
                  } else if (isDestructive) {
                    btnBg = '#DC2626';
                    textColor = '#FFFFFF';
                  }

                  return (
                    <TouchableOpacity
                      key={idx}
                      accessibilityRole="button"
                      activeOpacity={0.8}
                      onPress={() => handleClose(btn)}
                      style={[styles.button, { backgroundColor: btnBg }, !stackActions && dialogState.buttons.length > 1 && styles.buttonInline]}
                    >
                      <Text style={[styles.buttonText, { color: textColor }]}>
                        {btn.text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

export function useCustomDialog() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useCustomDialog must be used within a DialogProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 10,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  actionsStack: { flexDirection: 'column' },
  buttonInline: { flex: 1 },
  button: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '700',
  },
});
