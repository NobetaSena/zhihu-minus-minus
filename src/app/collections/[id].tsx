import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { getCollection, getCollectionDetail } from '@/api/zhihu';
import { CreationCard } from '@/components/CreationCard';
import { QueryErrorView } from '@/components/QueryErrorView';
import { Text, useThemeColor, View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useRefreshAction } from '@/hooks/useRefreshAction';
import { useZhihuInfiniteQuery } from '@/hooks/useZhihuInfiniteQuery';
import { useAuthStore } from '@/store/useAuthStore';
import type { ZhihuCollectionItem } from '@/types/zhihu';
import { getCollectionPreview } from '@/utils/collectionPreview';
import { refreshInfiniteQuery } from '@/utils/query';

export default function CollectionDetailScreen() {
  const colorScheme = useColorScheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  const primaryColor = useThemeColor({}, 'primary');
  const borderColor = Colors[colorScheme].border;

  useEffect(() => {
    navigation.setOptions({ title: '收藏夹' });
  }, [navigation]);

  const {
    data: collection,
    isError: collectionError,
    refetch: refetchCollection,
  } = useQuery({
    queryKey: ['collection-detail', id],
    queryFn: () => getCollection(id),
    placeholderData: () => getCollectionPreview(queryClient, id),
  });

  const {
    data: listData,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    refetch,
    isError: contentsError,
  } = useZhihuInfiniteQuery({
    queryKey: ['collection-contents', id],
    queryFn: ({ pageParam = 0 }) =>
      getCollectionDetail(id, 20, pageParam as number),
    initialPageParam: 0,
  });

  const { refresh, refreshing } = useRefreshAction(() =>
    Promise.all([
      refetchCollection(),
      refreshInfiniteQuery(queryClient, ['collection-contents', id]),
    ]),
  );

  const myId = useAuthStore((state) => state.me?.id);
  const creatorId = collection?.collection?.creator?.id;
  // 收藏夹内容接口不返回当前用户的收藏状态；自己的收藏夹里每一项都已收藏。
  const isOwnCollection =
    Boolean(myId) && creatorId != null && String(creatorId) === String(myId);

  const contents =
    listData?.pages
      .flatMap((page) => page.data)
      .filter((item) => item.content) || [];

  return (
    <View className="flex-1">
      <View
        className="p-5"
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: borderColor,
        }}
      >
        {collectionError ? (
          <QueryErrorView
            compact
            message="收藏夹信息加载失败"
            onRetry={() => void refetchCollection()}
          />
        ) : (
          <>
            {collection ? (
              <Text className="text-xl font-bold">
                {collection.collection?.title || '未命名收藏夹'}
              </Text>
            ) : (
              // 从链接直接进来时还不知道名称：占住同样的高度，不先显示假标题。
              <View
                accessible
                accessibilityLabel="正在加载收藏夹"
                className="bg-transparent"
              >
                <Text className="text-xl font-bold"> </Text>
                <View
                  className="absolute left-0 top-1 bottom-1 w-32 rounded-md"
                  style={{ backgroundColor: borderColor }}
                />
              </View>
            )}
            {collection?.collection?.description ? (
              <Text type="secondary" className="text-sm mt-2.5 leading-5">
                {collection?.collection?.description}
              </Text>
            ) : null}
          </>
        )}
      </View>

      <FlashList
        data={contents}
        keyExtractor={(item) => `${item.content.type}:${item.content.id}`}
        renderItem={({ item }: { item: ZhihuCollectionItem }) => {
          const content = item.content;
          if (!content) return null;
          const type = content.type === 'zvideo' ? 'video' : content.type;
          if (
            type !== 'answer' &&
            type !== 'article' &&
            type !== 'pin' &&
            type !== 'question' &&
            type !== 'video'
          )
            return null;
          return (
            <CreationCard
              item={content}
              type={type}
              // 别人的收藏夹不知道自己收没收藏，不能当成没收藏。
              defaultCollected={isOwnCollection || undefined}
            />
          );
        }}
        {...({ estimatedItemSize: 150 } as object)}
        onEndReached={() => {
          if (hasNextPage && !isFetching) void fetchNextPage();
        }}
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        ListEmptyComponent={() => (
          <View className="px-6 py-16 items-center">
            {isLoading ? (
              <ThemedLoadingIndicator />
            ) : contentsError ? (
              <QueryErrorView
                compact
                message="收藏内容加载失败"
                onRetry={() => void refetch()}
              />
            ) : (
              <Text type="secondary">这个收藏夹空空如也喵</Text>
            )}
          </View>
        )}
        ListFooterComponent={() =>
          isFetchingNextPage ? (
            <ActivityIndicator style={{ margin: 20 }} color={primaryColor} />
          ) : null
        }
      />
    </View>
  );
}
