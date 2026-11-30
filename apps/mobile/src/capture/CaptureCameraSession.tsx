import { Ionicons } from "@expo/vector-icons";
import { MAX_USER_JERSEY_PHOTOS } from "@kit/domain";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Linking, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { CameraDeniedScreen } from "@/capture/camera-denied-screen";
import { cameraStyle } from "@/capture/camera-style";
import { type CameraAccessAction, resolveCameraAccess } from "@/capture/cameraAccess";
import { useKitTheme } from "@/kit-theme";
import { buildTheme } from "@/kit-theme/theme";
import { copy } from "@/locales";
import { useKitFontsEnabled } from "@/theme/brand-fonts";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { textStyle } from "@/ui/text-style";

const CAMERA_CAPTURE_QUALITY = 0.8;

type CaptureCameraSessionProps = {
  initialPhotos?: string[];
  onComplete: (uris: string[]) => void;
  onClose: () => void;
  onGalleryEscape: (existingUris: string[]) => void;
  onPhotoCaptured?: (uri: string) => void;
};

/**
 * Repeat-capture session with in-app CameraView.
 *
 * Shoot-first: no role overlay on the viewfinder. Roles are assigned on Confirm
 * via fill order Forside → Bagside → Venstre → Højre → unlabeled Andet.
 *
 * Camera permission is deferred until shutter intent: CameraView is not mounted
 * until the user has granted permission via the shutter button.
 */
export function CaptureCameraSession({
  initialPhotos = [],
  onComplete,
  onClose,
  onGalleryEscape,
  onPhotoCaptured,
}: CaptureCameraSessionProps) {
  const insets = useStableSafeAreaInsets();
  const fontsEnabled = useKitFontsEnabled();
  const dark = buildTheme({ scheme: "dark", reduceMotion: useKitTheme().motion.reduced });
  const style = cameraStyle(dark);
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [isFocused, setIsFocused] = useState(true);
  const [pendingShot, setPendingShot] = useState(false);
  const [photoUris, setPhotoUris] = useState<string[]>(initialPhotos);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );

  const atPhotoCap = photoUris.length >= MAX_USER_JERSEY_PHOTOS;

  const captureFromCamera = useCallback(async () => {
    if (!cameraRef.current || atPhotoCap) {
      return;
    }

    const shot = await cameraRef.current.takePictureAsync({
      quality: CAMERA_CAPTURE_QUALITY,
      skipProcessing: Platform.OS === "ios",
    });

    if (!shot?.uri) {
      return;
    }

    setPhotoUris((current) => [...current, shot.uri]);
    onPhotoCaptured?.(shot.uri);
  }, [atPhotoCap, onPhotoCaptured]);

  const takeShot = useCallback(async () => {
    if (atPhotoCap) {
      return;
    }

    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        return;
      }
      setPendingShot(true);
      return;
    }

    await captureFromCamera();
  }, [atPhotoCap, captureFromCamera, permission?.granted, requestPermission]);

  useEffect(() => {
    if (!permission?.granted || !pendingShot || !isFocused) {
      return;
    }

    let cancelled = false;

    const runPendingShot = async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });

      if (cancelled || !cameraRef.current) {
        return;
      }

      await captureFromCamera();
      if (!cancelled) {
        setPendingShot(false);
      }
    };

    void runPendingShot();

    return () => {
      cancelled = true;
    };
  }, [captureFromCamera, isFocused, pendingShot, permission?.granted]);

  const access = resolveCameraAccess(permission);
  const showCamera = isFocused && permission?.granted;

  if (access.kind === "denied") {
    const run = (action: CameraAccessAction) => {
      if (action === "open-settings") {
        void Linking.openSettings();
        return;
      }
      onGalleryEscape(photoUris);
    };
    return <CameraDeniedScreen access={access} onAction={run} onClose={onClose} />;
  }

  const text = (variant: "label" | "headingSm") =>
    textStyle(dark, { variant, align: "center", fontsEnabled });
  const proceedDisabled = photoUris.length === 0;

  return (
    <View style={[style.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="light" />
      <View style={style.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.capture.common.close}
          onPress={onClose}
          style={style.headerSide}
        >
          <Ionicons name="close" size={dark.space.xl} color={dark.color.contentPrimary} />
        </Pressable>
        <View style={style.headerCount}>
          <Text style={text("headingSm")}>
            {copy.capture.camera.count(photoUris.length, MAX_USER_JERSEY_PHOTOS)}
          </Text>
        </View>
        <View style={style.headerSide} />
      </View>

      <View style={style.viewfinder}>
        {showCamera ? <CameraView ref={cameraRef} style={style.camera} facing="back" /> : null}
      </View>

      <View style={style.controls}>
        <Text style={text("label")}>
          {atPhotoCap ? copy.capture.photos.capHelper : copy.capture.camera.guide}
        </Text>

        <View style={style.shutterRow}>
          <View style={style.side}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {/* The filmstrip: newest first, so the last shot is the one in view. */}
              {[...photoUris].reverse().map((uri) => (
                <Image
                  key={uri}
                  source={{ uri }}
                  style={style.filmstrip}
                  accessibilityIgnoresInvertColors
                />
              ))}
            </ScrollView>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.capture.camera.shutter}
            accessibilityHint={copy.capture.camera.shutterHint}
            accessibilityState={{ disabled: atPhotoCap }}
            disabled={atPhotoCap}
            onPress={() => void takeShot()}
            style={({ pressed }) => [
              style.shutterRing,
              (atPhotoCap || pressed) && style.shutterDisabled,
            ]}
          >
            <View style={style.shutterCore} />
          </Pressable>
          <View style={style.sideEnd}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.capture.camera.proceed}
              accessibilityState={{ disabled: proceedDisabled }}
              disabled={photoUris.length === 0}
              onPress={() => onComplete(photoUris)}
              style={[style.proceed, proceedDisabled && style.proceedDisabled]}
            >
              <Text
                style={textStyle(dark, {
                  variant: "label",
                  color: proceedDisabled ? "contentDisabled" : "contentInverse",
                  fontsEnabled,
                })}
              >
                {copy.capture.camera.proceed}
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.capture.camera.gallery}
          onPress={() => onGalleryEscape(photoUris)}
          style={style.gallery}
        >
          <Text style={text("headingSm")}>{copy.capture.camera.gallery}</Text>
        </Pressable>
      </View>
    </View>
  );
}
