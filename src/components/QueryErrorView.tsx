import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { BouncyButton } from '@/components/BouncyButton';

import { Text, useThemeColor, View } from '@/components/Themed';
import {
  describeZhihuError,
  getZhihuErrorCode,
  ZHIHU_RISK_CONTROL_CODE,
} from '@/utils/zhihuError';

interface QueryErrorViewProps {
  message?: string;
  /** The failed request's error; its reason is shown under the message. */
  error?: unknown;
  onRetry: () => void;
  compact?: boolean;
  /**
   * The same content on Zhihu's website. Offered when Zhihu refuses the app:
   * opening the page there lets the app load it afterwards.
   */
  webPath?: string;
}

function OpenWebsiteButton({ path }: { path: string }) {
  const router = useRouter();
  return (
    <BouncyButton
      accessibilityRole="button"
      className="mt-1 px-5 py-2"
      onPress={() =>
        router.push({ pathname: '/settings/zhihu-web', params: { path } })
      }
    >
      <Text type="primary" className="text-sm">
        在网页中打开
      </Text>
    </BouncyButton>
  );
}

export function QueryErrorView({
  message = '加载失败，请检查网络后重试',
  error,
  onRetry,
  compact = false,
  webPath,
}: QueryErrorViewProps) {
  const primaryColor = useThemeColor({}, 'primary');
  const onPrimary = useThemeColor({}, 'onPrimary');
  const mutedColor = useThemeColor({}, 'textTertiary');
  const reason = describeZhihuError(error);

  return (
    <View
      className={`items-center justify-center bg-transparent ${compact ? 'px-4 py-5' : 'px-8 py-16'}`}
    >
      <Ionicons
        name="cloud-offline-outline"
        size={compact ? 26 : 40}
        color={mutedColor}
      />
      <Text type="secondary" className="text-center mt-2 text-sm">
        {message}
      </Text>
      {reason ? (
        <Text
          type="secondary"
          selectable
          className="text-center mt-1 text-xs"
          style={{ color: mutedColor }}
        >
          {reason}
        </Text>
      ) : null}
      <BouncyButton
        accessibilityRole="button"
        className="mt-3 px-5 py-2 rounded-full"
        style={{ backgroundColor: primaryColor }}
        onPress={onRetry}
      >
        <Text className="font-bold text-sm" style={{ color: onPrimary }}>
          重新加载
        </Text>
      </BouncyButton>
      {webPath && getZhihuErrorCode(error) === ZHIHU_RISK_CONTROL_CODE ? (
        <OpenWebsiteButton path={webPath} />
      ) : null}
    </View>
  );
}
