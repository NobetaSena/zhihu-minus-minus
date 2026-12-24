import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet } from 'react-native';
import type { FeedItem } from '@/api/zhihu/feed';
import {
  followTopic,
  getBestAnswerers,
  getTopic,
  getTopicChildren,
  getTopicFeed,
  getTopicParents,
  unfollowTopic,
} from '@/api/zhihu/topic';
import { getContentVoteCount, getContentVoteState } from '@/api/zhihu/voters';
import { BouncyButton } from '@/components/BouncyButton';
import { CollapsedContentRow } from '@/components/CollapsedContentRow';
import {
  type CollapsibleTabListProps,
  CollapsibleTabPager,
} from '@/components/CollapsibleTabPager';
import { FeedCard } from '@/components/FeedCard';
import { FollowButton } from '@/components/FollowButton';
import { ImagePreviewModal } from '@/components/ImagePreviewModal';
import { ProfileTabList } from '@/components/profile/ProfileTabList';
import { QueryErrorView } from '@/components/QueryErrorView';
import { StableAvatar } from '@/components/StableAvatar';
import { Text, useThemeColor, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useContentListFilter } from '@/hooks/useContentListFilter';
import { useOptimisticToggle } from '@/hooks/useOptimisticToggle';
import { useZhihuInfiniteQuery } from '@/hooks/useZhihuInfiniteQuery';
import type {
  ZhihuBestAnswerer,
  ZhihuTopic,
  ZhihuTopicFeedItem,
  ZhihuTopicFeedTarget,
} from '@/types/zhihu';
import { getTargetFilterSignals } from '@/utils/contentFilterSignals';
import {
  type ContentFilterSignals,
  isCollapsedGroup,
} from '@/utils/feedFilter';
import { getCachedImageSource } from '@/utils/imageSource';
import { refreshInfiniteQuery } from '@/utils/query';
import { getProfileAvatarOriginalUrl } from '@/utils/userProfile';

interface TopicListEntry {
  item: FeedItem;
  signals: ContentFilterSignals;
}

const TOPIC_TABS = [
  // { key: 'hot', label: '讨论' }, // api 404
  { key: 'top-answers', label: '精华' },
  { key: 'unanswered', label: '等待回答' },
  { key: 'structure', label: '话题结构' },
] as const;

export default function TopicDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const textColor = useThemeColor({}, 'text');
  const backgroundColor = useThemeColor({}, 'background');

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const {
    data: topic,
    isLoading: topicLoading,
    isError: topicError,
    refetch: refetchTopic,
  } = useQuery({
    queryKey: ['topic', id],
    queryFn: () => getTopic(id),
  });

  const followMutation = useOptimisticToggle<NonNullable<typeof topic>>({
    queryKey: ['topic', id],
    isActive: topic?.is_following,
    mutationFn: async () => {
      if (topic?.is_following) return unfollowTopic(id);
      return followTopic(id);
    },
    onUpdateCache: (old) => ({
      ...old,
      is_following: !old?.is_following,
      followers_count: old?.is_following
        ? Math.max(0, (old.followers_count ?? 0) - 1)
        : (old.followers_count ?? 0) + 1,
    }),
    successMessage: (isActive) => (isActive ? '已取消关注' : '已关注话题'),
  });

  const renderHeader = (): ReactNode => {
    if (!topic) {
      return topicLoading ? null : topicError ? (
        <QueryErrorView
          compact
          message="话题加载失败"
          onRetry={() => void refetchTopic()}
        />
      ) : (
        // 没有资料也要有头部，标签和内容才会显示。
        <View className="h-0" />
      );
    }

    const topicAvatarUrl = topic.avatar_url?.trim() || undefined;

    return (
      <>
        <View
          pointerEvents="box-none"
          className="flex-row p-5 items-center bg-transparent"
        >
          {topicAvatarUrl ? (
            <BouncyButton
              accessibilityRole="button"
              accessibilityLabel={`查看${topic.name || '话题'}的图标`}
              onPress={() => setPreviewImageUrl(topicAvatarUrl)}
            >
              <Image
                fadeDuration={0}
                source={getCachedImageSource(topicAvatarUrl)}
                className="w-16 h-16 rounded-xl"
                resizeMode="cover"
              />
            </BouncyButton>
          ) : (
            <Image
              fadeDuration={0}
              source={getCachedImageSource(topic.avatar_url)}
              className="w-16 h-16 rounded-xl"
              resizeMode="cover"
            />
          )}
          <View pointerEvents="none" className="ml-4 flex-1 bg-transparent">
            <Text className="text-xl font-bold">{topic.name}</Text>
            <Text type="secondary" className="text-sm mt-1">
              {topic.followers_count} 关注 · {topic.best_answers_count} 精华
            </Text>
          </View>
          <FollowButton
            following={Boolean(topic.is_following)}
            loading={followMutation.isPending}
            onPress={() => followMutation.mutate()}
          />
        </View>

        {topic.introduction ? (
          <View pointerEvents="none" className="px-5 mb-2 bg-transparent">
            <Text
              type="secondary"
              className="text-sm leading-5"
              numberOfLines={3}
            >
              {topic.introduction.replace(/<[^>]+>/g, '')}
            </Text>
          </View>
        ) : null}
      </>
    );
  };

  return (
    <View type="default" className="flex-1">
      <Stack.Screen
        options={{
          headerTitle: topic?.name || '话题',
          headerShadowVisible: false,
          headerStyle: { backgroundColor },
          headerTintColor: textColor,
        }}
      />

      <CollapsibleTabPager
        tabs={TOPIC_TABS}
        header={renderHeader()}
        renderPage={(tab, list, visited) =>
          tab === 'structure' ? (
            <TopicStructureTab
              id={id}
              list={list}
              visited={visited}
              refreshTopic={refetchTopic}
            />
          ) : (
            <TopicFeedTab
              id={id}
              type={tab}
              list={list}
              visited={visited}
              refreshTopic={refetchTopic}
            />
          )
        }
      />
      {topicLoading && !topic ? (
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center bg-transparent"
        >
          <ActivityIndicator style={{ marginTop: 100 }} />
        </View>
      ) : null}
      {previewImageUrl && (
        <ImagePreviewModal
          visible
          imageUrls={[previewImageUrl]}
          originalUrls={[
            getProfileAvatarOriginalUrl(previewImageUrl) !== previewImageUrl
              ? getProfileAvatarOriginalUrl(previewImageUrl)
              : undefined,
          ]}
          onClose={() => setPreviewImageUrl(null)}
        />
      )}
    </View>
  );
}

interface TopicTabProps {
  id: string;
  list: CollapsibleTabListProps;
  visited: boolean;
  refreshTopic: () => Promise<unknown>;
}

function TopicFeedTab({
  id,
  type,
  list,
  visited,
  refreshTopic,
}: TopicTabProps & { type: 'top-answers' | 'unanswered' }) {
  const queryClient = useQueryClient();
  const secondaryColor = useThemeColor({}, 'textSecondary');
  const { data, isLoading, ...query } = useZhihuInfiniteQuery({
    queryKey: ['topic-feed', id, type],
    queryFn: ({ pageParam = 0, signal }) =>
      getTopicFeed(id, type, pageParam, { signal }),
    initialPageParam: 0,
    enabled: visited,
  });
  const { filterItems, collapsedRowProps, resetCollapsed } =
    useContentListFilter('topic', JSON.stringify([id, type]));
  const items = useMemo(
    () =>
      data?.pages.flatMap((page) =>
        page.data
          .map(parseTopicFeedItem)
          .filter((item): item is TopicListEntry => item !== null),
      ) ?? [],
    [data],
  );
  const displayedItems = useMemo(
    () =>
      filterItems(
        items,
        (entry) => entry.signals,
        ({ item }) => `${item.type}-${item.id}`,
      ),
    [filterItems, items],
  );
  type Entry = (typeof displayedItems)[number];

  return (
    <ProfileTabList
      {...list}
      query={{
        ...query,
        data: displayedItems,
        pageCount: data?.pages.length,
        // 没打开过的标签还没有请求，也算在加载。
        isLoading: isLoading || !visited,
        refresh: () => {
          resetCollapsed();
          return Promise.all([
            refreshTopic(),
            refreshInfiniteQuery(queryClient, ['topic-feed', id, type]),
          ]);
        },
      }}
      keyExtractor={(value) => {
        const entry = value as Entry;
        return isCollapsedGroup(entry)
          ? entry.groupKey
          : `${entry.item.type}-${entry.item.id}`;
      }}
      getItemType={(value) => {
        const entry = value as Entry;
        return isCollapsedGroup(entry) ? 'collapsed' : entry.item.type;
      }}
      renderItem={(value) => {
        const entry = value as Entry;
        return isCollapsedGroup(entry) ? (
          <CollapsedContentRow group={entry} {...collapsedRowProps} />
        ) : (
          <FeedCard item={entry.item} />
        );
      }}
      emptyState={
        query.hasNextPage ? undefined : (
          <View className="items-center bg-transparent">
            <Ionicons
              name="document-text-outline"
              size={48}
              color={secondaryColor}
            />
            <Text type="secondary" className="mt-4">
              暂无内容
            </Text>
          </View>
        )
      }
    />
  );
}

const NO_NEXT_PAGE = async () => undefined;

function TopicStructureTab({ id, list, visited, refreshTopic }: TopicTabProps) {
  const parents = useQuery({
    queryKey: ['topic-parents', id],
    queryFn: () => getTopicParents(id),
    enabled: visited,
  });
  const children = useQuery({
    queryKey: ['topic-children', id],
    queryFn: () => getTopicChildren(id),
    enabled: visited,
  });
  const bestAnswerers = useQuery({
    queryKey: ['topic-best-answerers', id],
    queryFn: () => getBestAnswerers(id),
    enabled: visited,
  });
  const queries = [parents, children, bestAnswerers];
  const refetch = () => Promise.all(queries.map((query) => query.refetch()));
  const ready = queries.every((query) => query.data !== undefined);

  return (
    <ProfileTabList
      {...list}
      query={{
        // 三块内容合成一行，和另外两个标签用同一套滚动。
        data: ready ? ['structure'] : [],
        isLoading: !visited || queries.some((query) => query.isLoading),
        isError: queries.some((query) => query.isError),
        isFetching: queries.some((query) => query.isFetching),
        isFetchingNextPage: false,
        isFetchNextPageError: false,
        hasNextPage: false,
        refetch,
        fetchNextPage: NO_NEXT_PAGE,
        refresh: () => Promise.all([refreshTopic(), refetch()]),
      }}
      keyExtractor={String}
      renderItem={() => (
        <TopicStructureView
          parents={parents.data?.data || []}
          childTopics={children.data?.data || []}
          bestAnswerers={bestAnswerers.data?.data || []}
        />
      )}
    />
  );
}

function TopicStructureView({
  parents,
  childTopics,
  bestAnswerers,
}: {
  parents: ZhihuTopic[];
  childTopics: ZhihuTopic[];
  bestAnswerers: ZhihuBestAnswerer[];
}) {
  const router = useRouter();
  const sectionBorder = {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: useThemeColor({}, 'border'),
  };

  return (
    <View className="bg-transparent pb-10">
      {bestAnswerers.length > 0 && (
        <View className="px-5 py-4 bg-transparent" style={sectionBorder}>
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-base font-bold">最佳回答者</Text>
          </View>
          <View className="bg-transparent">
            {bestAnswerers.map((item) => (
              <BouncyButton
                key={item.member.id}
                className="flex-row items-center mb-4"
                onPress={() => router.push(`/user/${item.member.url_token}`)}
              >
                <StableAvatar
                  uri={item.member.avatar_url}
                  className="w-12 h-12 rounded-full mr-3"
                />
                <View className="flex-1">
                  <View className="flex-row items-center">
                    <Text className="font-bold text-[15px] mr-1">
                      {item.member.name}
                    </Text>
                    {item.member.badge && item.member.badge.length > 0 && (
                      <Ionicons
                        name="checkmark-circle"
                        size={14}
                        color="#0066FF"
                      />
                    )}
                  </View>
                  <Text type="secondary" className="text-xs" numberOfLines={1}>
                    {item.member.headline}
                  </Text>
                  <Text type="secondary" className="text-xs mt-1">
                    {item.answer_count} 回答 ·{' '}
                    {item.answer_votes >= 1000
                      ? `${(item.answer_votes / 1000).toFixed(1)}k`
                      : item.answer_votes}{' '}
                    赞同
                  </Text>
                </View>
              </BouncyButton>
            ))}
          </View>
        </View>
      )}

      {parents.length > 0 && (
        <View className="px-5 py-4 bg-transparent" style={sectionBorder}>
          <Text className="text-base font-bold mb-3">父话题</Text>
          <View className="flex-row flex-wrap bg-transparent">
            {parents.map((topic) => (
              <TopicItem key={topic.id} topic={topic} />
            ))}
          </View>
        </View>
      )}

      {childTopics.length > 0 && (
        <View className="px-5 py-4 bg-transparent">
          <Text className="text-base font-bold mb-3">子话题</Text>
          <View className="flex-row flex-wrap bg-transparent">
            {childTopics.map((topic) => (
              <TopicItem key={topic.id} topic={topic} />
            ))}
          </View>
        </View>
      )}

      {parents.length === 0 &&
        childTopics.length === 0 &&
        bestAnswerers.length === 0 && (
          <View className="p-10 items-center bg-transparent">
            <Text type="secondary">暂无话题层级数据</Text>
          </View>
        )}
    </View>
  );
}

function TopicItem({ topic }: { topic: ZhihuTopic }) {
  const router = useRouter();
  const colorScheme = useColorScheme();

  return (
    <BouncyButton
      onPress={() => router.push(`/topic/${topic.id}`)}
      className="flex-row items-center p-3 mb-3 mr-3 rounded-xl border w-[46%]"
      style={{
        borderColor: Colors[colorScheme].border,
        backgroundColor: Colors[colorScheme].surface,
      }}
    >
      <Image
        fadeDuration={0}
        source={getCachedImageSource(topic.avatar_url)}
        className="w-8 h-8 rounded-lg"
      />
      <View className="ml-2.5 flex-1 bg-transparent">
        <Text className="text-sm font-bold" numberOfLines={1}>
          {topic.name}
        </Text>
      </View>
    </BouncyButton>
  );
}

function parseTopicFeedItem(item: ZhihuTopicFeedItem): TopicListEntry | null {
  const target: ZhihuTopicFeedTarget = 'target' in item ? item.target : item;
  const type = target.type;
  let appType: 'answers' | 'articles' | 'pins' | 'questions' | null = null;
  if (type === 'answer') appType = 'answers';
  else if (type === 'article') appType = 'articles';
  else if (type === 'pin') appType = 'pins';
  else if (type === 'question') appType = 'questions';

  if (!appType || target.id == null || String(target.id).trim() === '')
    return null;

  // Extract content for pins (thoughts)
  let excerpt = target.excerpt || '';
  if (type === 'pin' && Array.isArray(target.content)) {
    const textContent = target.content.find(
      (content) => content.type === 'text',
    );
    excerpt = textContent
      ? (textContent.content ?? '')
      : target.content[0]?.content || '';
  }

  // Extract images
  const image =
    target.thumbnail ||
    (target.topic_thumbnails && target.topic_thumbnails.length > 0
      ? target.topic_thumbnails[0]
      : null) ||
    target.content_img?.[0] ||
    (type === 'pin' && Array.isArray(target.content)
      ? target.content.find((content) => content.type === 'image')?.url
      : null);

  return {
    signals: getTargetFilterSignals(target, true),
    item: {
      id: String(target.id),
      title:
        target.question?.title || target.title || target.excerpt_title || '',
      questionId:
        target.question?.id?.toString() ||
        (type === 'question' ? target.id?.toString() : ''),
      author: {
        id: target.author?.id || '',
        url_token: target.author?.url_token || '',
        name: target.author?.name || '匿名用户',
        avatar:
          target.author?.avatar_url ||
          'https://picx.zhimg.com/v2-abed1a8c04700ba7d72b45195223e0ff_l.jpg',
        headline: target.author?.headline || '',
      },
      excerpt: excerpt.replace(/<[^>]+>/g, ''),
      ...(appType === 'answers' &&
        Array.isArray(target.endorsements) && {
          endorsements: target.endorsements,
        }),
      image: image ?? null,
      voteCount: getContentVoteCount(appType, target) ?? 0,
      commentCount: target.comment_count || 0,
      voted: getContentVoteState(appType, target) ?? 0,
      type: appType,
    },
  };
}
