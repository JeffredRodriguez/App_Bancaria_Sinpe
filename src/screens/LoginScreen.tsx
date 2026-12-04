import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { MotiView } from "moti";
import { useEffect, useMemo, useState } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import FuturisticBackground from "@/components/FuturisticBackground";
import NeonSelectField from "@/components/NeonSelectField";
import NeonTextField from "@/components/NeonTextField";
import PrimaryButton from "@/components/PrimaryButton";
import { useBankStore } from "@/store/useBankStore";
import { Theme, useTheme } from "@/theme/ThemeProvider";
import { formatPhoneNumber, sanitizePhoneInput, PHONE_REQUIRED_LENGTH } from "@/utils/phone";

const bankLogo = require("../../assets/bancocostarica.png");

type IdFormatConfig = {
  sanitize: (input: string) => string;
  format: (raw: string) => string;
  requiredLength: number;
};

const sanitizeDigits = (value: string) => value.replace(/\D/g, "");

const sanitizeAlphanumericUpper = (value: string) =>
  value.replace(/[^0-9A-Za-z]/g, "").toUpperCase();

const formatSegments = (raw: string, segments: number[]) => {
  let cursor = 0;
  const parts: string[] = [];
  for (const segment of segments) {
    if (cursor >= raw.length) {
      break;
    }
    const slice = raw.slice(cursor, cursor + segment);
    parts.push(slice);
    cursor += slice.length;
  }
  if (cursor < raw.length) {
    parts.push(raw.slice(cursor));
  }
  return parts.join("-");
};

const ID_FORMAT_CONFIG: Record<string, IdFormatConfig> = {
  "cedula-persona": {
    sanitize: (input) => sanitizeDigits(input).slice(0, 9),
    format: (raw) => formatSegments(raw, [1, 4, 4]),
    requiredLength: 9,
  },
  "cedula-juridica": {
    sanitize: (input) => sanitizeDigits(input).slice(0, 10),
    format: (raw) => formatSegments(raw, [1, 3, 6]),
    requiredLength: 10,
  },
  pasaporte: {
    sanitize: (input) => sanitizeAlphanumericUpper(input).slice(0, 9),
    format: (raw) => raw,
    requiredLength: 9,
  },
  dimex: {
    sanitize: (input) => sanitizeDigits(input).slice(0, 12),
    format: (raw) => raw,
    requiredLength: 12,
  },
  didi: {
    sanitize: (input) => sanitizeAlphanumericUpper(input).slice(0, 10),
    format: (raw) => formatSegments(raw, [2, 4, 4]),
    requiredLength: 10,
  },
};

const sanitizeIdInput = (type: string, value: string) => {
  const config = ID_FORMAT_CONFIG[type];
  return config ? config.sanitize(value) : value.replace(/\s+/g, "");
};

const formatIdValue = (type: string, raw: string) => {
  const config = ID_FORMAT_CONFIG[type];
  return config ? config.format(raw) : raw;
};

const getIdRequiredLength = (type: string) =>
  ID_FORMAT_CONFIG[type]?.requiredLength ?? 1;

const ID_TYPE_OPTIONS = [
  {
    value: "cedula-persona",
    label: "Cédula de identidad",
    description: "Ciudadanía nacional",
    placeholder: "1-1234-5678",
  },
  {
    value: "cedula-juridica",
    label: "Cédula jurídica",
    description: "Empresas y organizaciones",
    placeholder: "3-101-123456",
  },
  {
    value: "pasaporte",
    label: "Pasaporte",
    description: "Documentos internacionales",
    placeholder: "AA1234567",
  },
  {
    value: "dimex",
    label: "DIMEX",
    description: "Documento para extranjeros residentes",
    placeholder: "123456789012",
  },
  {
    value: "didi",
    label: "DIDI",
    description: "Documento de identidad digital",
    placeholder: "CR-DIDI-1234",
  },
] as const;

const withOpacity = (color: string, alpha: number) => {
  if (color.startsWith("#")) {
    let hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((char) => char + char)
        .join("");
    }
    if (hex.length === 6) {
      const value = Number.parseInt(hex, 16);
      const r = (value >> 16) & 255;
      const g = (value >> 8) & 255;
      const b = value & 255;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  const rgbaMatch = color.match(/^rgba?\(([^)]+)\)$/i);
  if (rgbaMatch) {
    const parts = rgbaMatch[1].split(",").map((part) => part.trim());
    const [r = "0", g = "0", b = "0"] = parts;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return color;
};

const LoginScreen = () => {
  const { theme } = useTheme();
  const palette = theme.palette;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const {
    login,
    isAuthenticated,
    user,
  } = useBankStore();
  const [idRaw, setIdRaw] = useState("");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idType, setIdType] = useState<string>(() => {
    const found = ID_TYPE_OPTIONS.find(
      (option) => option.label === user.idType,
    );
    return found?.value ?? ID_TYPE_OPTIONS[0].value;
  });

  const [biometricHint, setBiometricHint] = useState<string | null>(null);
  const [biometricLoading, setBiometricLoading] = useState(false);

  const formattedId = useMemo(
    () => formatIdValue(idType, idRaw),
    [idType, idRaw],
  );
  const formattedPhone = useMemo(
    () => formatPhoneNumber(phoneRaw),
    [phoneRaw],
  );
  const idRequiredLength = useMemo(
    () => getIdRequiredLength(idType),
    [idType],
  );
  const normalizedError = useMemo(() => {
    if (!error) {
      return null;
    }
    return error.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }, [error]);
  const idErrorMessage = normalizedError && !normalizedError.includes("telefono")
    ? error ?? undefined
    : undefined;
  const phoneErrorMessage = normalizedError?.includes("telefono")
    ? error ?? undefined
    : undefined;

  useEffect(() => {
    const match = ID_TYPE_OPTIONS.find(
      (option) => option.label === user.idType,
    );
    if (match) {
      setIdType(match.value);
    }
  }, [user.idType]);

  const selectedIdType = useMemo(
    () =>
      ID_TYPE_OPTIONS.find((option) => option.value === idType) ??
      ID_TYPE_OPTIONS[0],
    [idType],
  );

  useEffect(() => {
    if (isAuthenticated) {
      router.replace("/(app)/home");
    }
  }, [isAuthenticated, router]);

  const welcomeMessage = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Buenos días";
    if (hour < 18) return "Buenas tardes";
    return "Buenas noches";
  }, []);

  const idKeyboardType = useMemo(
    () => (idType === "pasaporte" || idType === "didi" ? "default" : "numbers-and-punctuation"),
    [idType],
  );

  const handleIdTypeChange = (nextValue: string) => {
    setIdType(nextValue);
    setIdRaw("");
    setError(null);
  };

  const handleIdChange = (text: string) => {
    setError(null);
    setIdRaw(sanitizeIdInput(idType, text));
  };

  const handlePhoneChange = (text: string) => {
    setError(null);
    setPhoneRaw(sanitizePhoneInput(text));
  };

  const handleSubmit = () => {
    setError(null);
    setBiometricHint(null);
    if (!idRaw || idRaw.length < idRequiredLength) {
      setError(`Ingresa un ${selectedIdType.label.toLowerCase()} válido.`);
      return;
    }
    if (!phoneRaw || phoneRaw.length < PHONE_REQUIRED_LENGTH) {
      setError("Ingresa un número de teléfono válido.");
      return;
    }
    const displayId = formatIdValue(idType, idRaw);
    const displayPhone = formatPhoneNumber(phoneRaw);
    setLoading(true);
    setTimeout(() => {
      const success = login({
        id: displayId,
        phone: displayPhone,
        idType: selectedIdType.label,
      });
      setLoading(false);
      if (!success) {
        setError("No pudimos validar tus datos, intenta de nuevo.");
        return;
      }
      router.replace("/(app)/home");
    }, 600);
  };

  const handleBiometricLogin = async () => {
    if (biometricLoading) {
      return;
    }
    setBiometricHint(null);
    setBiometricLoading(true);
    try {
      if (Platform.OS === "web") {
        setBiometricHint("El acceso biométrico está disponible desde la aplicación móvil.");
        return;
      }

      const [hasHardware, isEnrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      if (!hasHardware) {
        setBiometricHint("Este dispositivo no cuenta con un sensor biométrico compatible.");
        return;
      }
      if (!isEnrolled) {
        setBiometricHint("Configura tu huella o biometría en los ajustes del dispositivo para continuar.");
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Desbloquea tu cuenta",
        cancelLabel: "Cancelar",
        disableDeviceFallback: true,
      });
      if (!result.success) {
        setBiometricHint(
          result.error === "user_cancel"
            ? "Autenticación cancelada."
            : "No se pudo confirmar tu identidad. Inténtalo de nuevo.",
        );
        return;
      }

      const loggedIn = login({
        id: user.id,
        phone: user.phone,
        idType: user.idType,
      });
      if (loggedIn) {
        router.replace("/(app)/home");
      } else {
        setBiometricHint("No fue posible recuperar los datos de acceso de este dispositivo.");
      }
    } catch (error) {
      setBiometricHint(
        error instanceof Error
          ? `No se pudo iniciar la autenticación biométrica: ${error.message}`
          : "No se pudo iniciar la autenticación biométrica.",
      );
    } finally {
      setBiometricLoading(false);
    }
  };

  return (
    <FuturisticBackground>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <MotiView
          style={styles.container}
          from={{ opacity: 0, translateY: 24 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{
            opacity: { type: "timing", duration: 500 },
            translateY: { type: "timing", duration: 500 },
          }}
        >
          <MotiView
            from={{ opacity: 0, translateY: 30 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{
              opacity: { type: "timing", duration: 600 },
              translateY: { type: "timing", duration: 600 },
            }}
            style={styles.header}
          >
            <View style={styles.logoBadge}>
                <Image
                  source={bankLogo}
                  style={styles.logoImage}
                  resizeMode="contain"
                  accessible
                  accessibilityLabel="Logo Banco de Costa Rica"
                />
            </View>
            <Text style={styles.greeting}>{welcomeMessage}</Text>
            <Text style={styles.title}>Bienvenido de nuevo</Text>
            <Text style={styles.subtitle}>
              Gestiona tu SINPE Móvil con una experiencia nueva y segura.
            </Text>
          </MotiView>

          <View style={styles.form}>
            <MotiView
              from={{ opacity: 0, translateY: 24 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{
                opacity: { type: "timing", duration: 600, delay: 150 },
                translateY: { type: "timing", duration: 600, delay: 150 },
              }}
              style={styles.card}
            >
              <Text style={styles.cardTitle}>Datos de acceso</Text>
              <NeonSelectField
                label="Tipo de identificación"
                value={idType}
                onValueChange={handleIdTypeChange}
                options={ID_TYPE_OPTIONS.map((option) => ({
                  value: option.value,
                  label: option.label,
                  description: option.description,
                }))}
                placeholder="Selecciona un documento"
                helpText="Selecciona el documento con el que deseas iniciar sesión."
                icon={
                  <MaterialCommunityIcons
                    name="card-account-details"
                    size={20}
                    color={palette.accentCyan}
                  />
                }
              />
              <NeonTextField
                label="Número de identificación"
                placeholder={selectedIdType.placeholder}
                value={formattedId}
                autoCapitalize="characters"
                onChangeText={handleIdChange}
                keyboardType={idKeyboardType}
                icon={
                  <MaterialCommunityIcons
                    name="card-account-details-outline"
                    size={20}
                    color={palette.accentCyan}
                  />
                }
                errorMessage={idErrorMessage}
              />
              <NeonTextField
                label="Número telefónico"
                placeholder={user.phone}
                value={formattedPhone}
                keyboardType="phone-pad"
                onChangeText={handlePhoneChange}
                allowOnlyNumeric
                icon={
                  <MaterialCommunityIcons
                    name="cellphone"
                    size={20}
                    color={palette.accentCyan}
                  />
                }
                errorMessage={phoneErrorMessage}
              />
              <PrimaryButton
                label="Ingresar"
                onPress={handleSubmit}
                loading={loading}
              />
              <View style={styles.biometricSection}>
                <View style={styles.biometricCopy}>
                  <Text style={styles.biometricTitle}>Acceso biométrico</Text>
                  <Text style={styles.biometricSubtitle}>
                    Usa la huella o el método biométrico configurado en este dispositivo.
                  </Text>
                </View>
                <Pressable
                  onPress={handleBiometricLogin}
                  disabled={biometricLoading}
                  style={styles.biometricPressable}
                  accessibilityRole="button"
                  accessibilityLabel="Ingresar con huella o biometría"
                  accessibilityHint="Abre la autenticación segura del dispositivo"
                >
                  <MotiView
                    key={biometricLoading ? "biometric-scanning" : "biometric-idle"}
                    style={styles.biometricOval}
                    from={{ scale: 1, opacity: 0.8 }}
                    animate={
                      biometricLoading
                        ? { scale: 1.06, opacity: 1 }
                        : { scale: 1, opacity: 0.9 }
                    }
                    transition={{
                      scale: {
                        type: "timing",
                        duration: 850,
                        loop: biometricLoading,
                      },
                      opacity: {
                        type: "timing",
                        duration: 850,
                        loop: biometricLoading,
                      },
                    }}
                  >
                    <MaterialCommunityIcons
                      name="fingerprint"
                      size={52}
                      color={palette.accentCyan}
                    />
                    {biometricLoading ? (
                      <MotiView
                        style={styles.biometricScanLine}
                        from={{ translateY: -30, opacity: 0.2 }}
                        animate={{ translateY: 30, opacity: 0.9 }}
                        transition={{
                          translateY: {
                            type: "timing",
                            duration: 1000,
                            loop: true,
                          },
                          opacity: {
                            type: "timing",
                            duration: 1000,
                            loop: true,
                          },
                        }}
                      />
                    ) : null}
                  </MotiView>
                  <Text style={styles.biometricActionLabel}>
                    {biometricLoading ? "Verificando identidad..." : "Toca para desbloquear"}
                  </Text>
                </Pressable>
                {biometricHint ? (
                  <Text style={styles.biometricHint}>{biometricHint}</Text>
                ) : null}
              </View>
            </MotiView>
          </View>
        </MotiView>
      </ScrollView>
    </FuturisticBackground>
  );
};

const createStyles = (theme: Theme) => {
  const { palette, components } = theme;
  const cardTokens = components.card;
  return StyleSheet.create({
    scroll: {
      flexGrow: 1,
    },
    container: {
      flex: 1,
      paddingHorizontal: 24,
      paddingVertical: 48,
      gap: 40,
    },
    header: {
      gap: 16,
      alignItems: "flex-start",
    },
    logoBadge: {
      padding: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    logoImage: {
      width: 56,
      height: 56,
    },
    greeting: {
      fontSize: 16,
      letterSpacing: 1.5,
      textTransform: "uppercase",
      color: palette.textMuted,
      fontWeight: "600",
    },
    title: {
      fontSize: 20,
      color: palette.textPrimary,
      fontWeight: "800",
    },
    subtitle: {
      fontSize: 15,
      color: palette.textSecondary,
      lineHeight: 22,
    },
    form: {
      flex: 1,
    },
    card: {
      borderRadius: 28,
      padding: 24,
      backgroundColor: cardTokens.background,
      borderWidth: cardTokens.borderWidth,
      borderColor: cardTokens.border,
      gap: 20,
    },
    cardTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: palette.textPrimary,
    },
    biometricSection: {
      borderTopWidth: 1,
      borderColor: withOpacity(palette.textPrimary, 0.06),
      paddingTop: 18,
      alignItems: "center",
      gap: 14,
    },
    biometricCopy: {
      alignItems: "center",
      gap: 4,
    },
    biometricTitle: {
      color: palette.textPrimary,
      fontWeight: "700",
      fontSize: 16,
    },
    biometricSubtitle: {
      color: palette.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      textAlign: "center",
    },
    biometricPressable: {
      alignItems: "center",
      gap: 10,
      paddingVertical: 4,
    },
    biometricOval: {
      width: 180,
      height: 104,
      borderRadius: 60,
      borderWidth: 2,
      borderColor: withOpacity(palette.accentCyan, 0.6),
      backgroundColor: withOpacity(palette.accentCyan, 0.08),
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    biometricScanLine: {
      position: "absolute",
      left: 18,
      right: 18,
      height: 2,
      backgroundColor: palette.accentCyan,
      shadowColor: palette.accentCyan,
      shadowOpacity: 0.9,
      shadowRadius: 8,
      elevation: 4,
    },
    biometricActionLabel: {
      color: palette.accentCyan,
      fontWeight: "600",
    },
    biometricHint: {
      color: palette.textSecondary,
      fontSize: 12,
      lineHeight: 18,
      textAlign: "center",
    },
  });
};

export default LoginScreen;
