import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { showCustomAlert } from '../context/DialogContext';
import { uploadImageToCloudinary } from '../services/cloudinary';

export function useProfilePhoto(onUpdateAvatar?: (url: string) => Promise<void>) {
  const busy = useRef(false);
  const [uploading, setUploading] = useState(false);

  async function pickPhoto(source: 'camera' | 'gallery') {
    if (!onUpdateAvatar || busy.current) return;
    busy.current = true;
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          showCustomAlert('Acesso à câmara', 'Permite o acesso à câmara nas definições do dispositivo.');
          return;
        }
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      };
      const result = await (source === 'camera'
        ? ImagePicker.launchCameraAsync(options)
        : ImagePicker.launchImageLibraryAsync(options));
      if (result.canceled || !result.assets[0]) return;

      setUploading(true);
      const asset = result.assets[0];
      const input = asset.base64 ? 'data:image/jpeg;base64,' + asset.base64
        : { uri: asset.uri, name: asset.fileName ?? undefined, type: asset.mimeType ?? undefined };
      const url = await uploadImageToCloudinary(input);
      await onUpdateAvatar(url);
      showCustomAlert('Foto de perfil atualizada', 'A nova foto foi guardada.', undefined, 'success');
    } catch (error) {
      showCustomAlert('Não foi possível guardar a foto',
        error instanceof Error ? error.message : 'Tenta novamente.', undefined, 'warning');
    } finally {
      busy.current = false;
      setUploading(false);
    }
  }

  function openPhotoOptions() {
    if (!onUpdateAvatar || busy.current) return;
    showCustomAlert('Foto de perfil', 'Escolhe como adicionar a tua foto.', [
      { text: 'Tirar foto', onPress: () => { void pickPhoto('camera'); } },
      { text: 'Escolher da galeria', onPress: () => { void pickPhoto('gallery'); } },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  return { uploading, openPhotoOptions };
}
