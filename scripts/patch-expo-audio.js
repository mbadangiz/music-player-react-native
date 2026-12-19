#!/usr/bin/env node
/**
 * Patches expo-audio on Android:
 * 1. MetadataInjectingPlayer.kt: explicitly forwards all Media3 Player.Listener
 *    callbacks instead of relying on Kotlin interface delegation (`by listener`),
 *    which silently drops Java default methods (such as `onTimelineChanged` and
 *    `onMediaItemTransition`) and causes MediaSession `Invalid PlayerInfo update`
 *    crashes when AudioPlaylist items change.
 * 2. AudioPlaylist.kt: when running in single-item native mode (trackCount <= 1),
 *    forwards lock-screen Next/Previous button presses to JS via `trackChanged`
 *    with sentinel indices (1 for next, -1 for previous), and resets
 *    `previousMediaItemIndex` on `clear()`.
 */

const fs = require('fs');
const path = require('path');

const audioAndroidBase = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-audio',
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'audio',
);

function patchMetadataInjectingPlayer() {
  const targetPath = path.join(audioAndroidBase, 'service', 'MetadataInjectingPlayer.kt');

  if (!fs.existsSync(targetPath)) {
    console.log('[patch-expo-audio] MetadataInjectingPlayer.kt not found, skipping.');
    return;
  }

  const content = fs.readFileSync(targetPath, 'utf8');

  if (content.includes('override fun onTimelineChanged(')) {
    console.log('[patch-expo-audio] MetadataInjectingPlayer.kt already patched.');
    return;
  }

  const originalImports = [
    'import androidx.media3.common.FlagSet',
    'import androidx.media3.common.ForwardingPlayer',
    'import androidx.media3.common.MediaMetadata',
    'import androidx.media3.common.Player',
    'import androidx.media3.common.util.UnstableApi',
  ].join('\n');

  const patchedImports = [
    'import androidx.media3.common.AudioAttributes',
    'import androidx.media3.common.DeviceInfo',
    'import androidx.media3.common.FlagSet',
    'import androidx.media3.common.ForwardingPlayer',
    'import androidx.media3.common.MediaItem',
    'import androidx.media3.common.MediaMetadata',
    'import androidx.media3.common.PlaybackException',
    'import androidx.media3.common.PlaybackParameters',
    'import androidx.media3.common.Player',
    'import androidx.media3.common.Timeline',
    'import androidx.media3.common.TrackSelectionParameters',
    'import androidx.media3.common.Tracks',
    'import androidx.media3.common.VideoSize',
    'import androidx.media3.common.text.Cue',
    'import androidx.media3.common.text.CueGroup',
    'import androidx.media3.common.util.UnstableApi',
  ].join('\n');

  const originalListenerBlock = `  private inner class MetadataForwardingListener(
    private val listener: Player.Listener
  ) : Player.Listener by listener {
    override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) {
      listener.onMediaMetadataChanged(this@MetadataInjectingPlayer.mediaMetadata)
    }

    override fun onEvents(player: Player, events: Player.Events) {
      listener.onEvents(this@MetadataInjectingPlayer, events)
    }
  }`;

  const patchedListenerBlock = `  // Explicitly forward every Player.Listener callback because Kotlin \`by\` delegation
  // does not forward Java default interface methods, which drops timeline/transition updates.
  private inner class MetadataForwardingListener(
    private val listener: Player.Listener
  ) : Player.Listener {
    override fun onEvents(player: Player, events: Player.Events) {
      listener.onEvents(this@MetadataInjectingPlayer, events)
    }

    override fun onTimelineChanged(timeline: Timeline, reason: Int) {
      listener.onTimelineChanged(timeline, reason)
    }

    override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
      listener.onMediaItemTransition(mediaItem, reason)
    }

    override fun onTracksChanged(tracks: Tracks) {
      listener.onTracksChanged(tracks)
    }

    override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) {
      listener.onMediaMetadataChanged(this@MetadataInjectingPlayer.mediaMetadata)
    }

    override fun onPlaylistMetadataChanged(mediaMetadata: MediaMetadata) {
      listener.onPlaylistMetadataChanged(mediaMetadata)
    }

    override fun onIsLoadingChanged(isLoading: Boolean) {
      listener.onIsLoadingChanged(isLoading)
    }

    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onLoadingChanged(isLoading: Boolean) {
      listener.onIsLoadingChanged(isLoading)
    }

    override fun onAvailableCommandsChanged(availableCommands: Player.Commands) {
      listener.onAvailableCommandsChanged(availableCommands)
    }

    override fun onTrackSelectionParametersChanged(parameters: TrackSelectionParameters) {
      listener.onTrackSelectionParametersChanged(parameters)
    }

    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onPlayerStateChanged(playWhenReady: Boolean, playbackState: Int) {
      listener.onPlayerStateChanged(playWhenReady, playbackState)
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
      listener.onPlaybackStateChanged(playbackState)
    }

    override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
      listener.onPlayWhenReadyChanged(playWhenReady, reason)
    }

    override fun onPlaybackSuppressionReasonChanged(playbackSuppressionReason: Int) {
      listener.onPlaybackSuppressionReasonChanged(playbackSuppressionReason)
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      listener.onIsPlayingChanged(isPlaying)
    }

    override fun onRepeatModeChanged(repeatMode: Int) {
      listener.onRepeatModeChanged(repeatMode)
    }

    override fun onShuffleModeEnabledChanged(shuffleModeEnabled: Boolean) {
      listener.onShuffleModeEnabledChanged(shuffleModeEnabled)
    }

    override fun onPlayerError(error: PlaybackException) {
      listener.onPlayerError(error)
    }

    override fun onPlayerErrorChanged(error: PlaybackException?) {
      listener.onPlayerErrorChanged(error)
    }

    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onPositionDiscontinuity(reason: Int) {
      listener.onPositionDiscontinuity(reason)
    }

    override fun onPositionDiscontinuity(
      oldPosition: Player.PositionInfo,
      newPosition: Player.PositionInfo,
      reason: Int
    ) {
      listener.onPositionDiscontinuity(oldPosition, newPosition, reason)
    }

    override fun onPlaybackParametersChanged(playbackParameters: PlaybackParameters) {
      listener.onPlaybackParametersChanged(playbackParameters)
    }

    override fun onSeekBackIncrementChanged(seekBackIncrementMs: Long) {
      listener.onSeekBackIncrementChanged(seekBackIncrementMs)
    }

    override fun onSeekForwardIncrementChanged(seekForwardIncrementMs: Long) {
      listener.onSeekForwardIncrementChanged(seekForwardIncrementMs)
    }

    override fun onMaxSeekToPreviousPositionChanged(maxSeekToPreviousPositionMs: Long) {
      listener.onMaxSeekToPreviousPositionChanged(maxSeekToPreviousPositionMs)
    }

    override fun onAudioSessionIdChanged(audioSessionId: Int) {
      listener.onAudioSessionIdChanged(audioSessionId)
    }

    override fun onAudioAttributesChanged(audioAttributes: AudioAttributes) {
      listener.onAudioAttributesChanged(audioAttributes)
    }

    override fun onVolumeChanged(volume: Float) {
      listener.onVolumeChanged(volume)
    }

    override fun onSkipSilenceEnabledChanged(skipSilenceEnabled: Boolean) {
      listener.onSkipSilenceEnabledChanged(skipSilenceEnabled)
    }

    override fun onDeviceInfoChanged(deviceInfo: DeviceInfo) {
      listener.onDeviceInfoChanged(deviceInfo)
    }

    override fun onDeviceVolumeChanged(volume: Int, muted: Boolean) {
      listener.onDeviceVolumeChanged(volume, muted)
    }

    override fun onVideoSizeChanged(videoSize: VideoSize) {
      listener.onVideoSizeChanged(videoSize)
    }

    override fun onSurfaceSizeChanged(width: Int, height: Int) {
      listener.onSurfaceSizeChanged(width, height)
    }

    override fun onRenderedFirstFrame() {
      listener.onRenderedFirstFrame()
    }

    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onCues(cues: List<Cue>) {
      listener.onCues(cues)
    }

    override fun onCues(cueGroup: CueGroup) {
      listener.onCues(cueGroup)
    }

    override fun onMetadata(metadata: androidx.media3.common.Metadata) {
      listener.onMetadata(metadata)
    }
  }`;

  const normalized = content.replace(/\r\n/g, '\n');

  if (!normalized.includes(originalImports) || !normalized.includes(originalListenerBlock)) {
    console.error('[patch-expo-audio] Unexpected MetadataInjectingPlayer.kt structure; patch not applied.');
    process.exit(1);
  }

  const updated = normalized
    .replace(originalImports, patchedImports)
    .replace(originalListenerBlock, patchedListenerBlock);

  fs.writeFileSync(targetPath, updated, 'utf8');
  console.log('[patch-expo-audio] Successfully patched MetadataInjectingPlayer.kt.');
}

function patchAudioPlaylist() {
  const targetPath = path.join(audioAndroidBase, 'AudioPlaylist.kt');

  if (!fs.existsSync(targetPath)) {
    console.log('[patch-expo-audio] AudioPlaylist.kt not found, skipping.');
    return;
  }

  let content = fs.readFileSync(targetPath, 'utf8').replace(/\r\n/g, '\n');
  let changed = false;

  if (!content.includes('emitTrackChanged(0, 1)')) {
    const originalControlsBlock = `  override fun nextTrack() {
    next()
  }

  override fun previousTrack() {
    previous()
  }`;

    const patchedControlsBlock = `  override fun nextTrack() {
    if (trackCount <= 1) {
      emitTrackChanged(0, 1)
    } else {
      next()
    }
  }

  override fun previousTrack() {
    if (trackCount <= 1) {
      emitTrackChanged(0, -1)
    } else {
      previous()
    }
  }`;

    if (!content.includes(originalControlsBlock)) {
      console.error('[patch-expo-audio] Unexpected AudioPlaylist.kt controls structure; patch not applied.');
      process.exit(1);
    }
    content = content.replace(originalControlsBlock, patchedControlsBlock);
    changed = true;
  }

  if (!content.includes('isClearingMediaItems')) {
    const originalField = '  private var previousMediaItemIndex = 0';
    const patchedField = `  private var previousMediaItemIndex = 0
  private var isClearingMediaItems = false`;

    const originalClearRegex = /  fun clear\(\) \{\n    ref\.pause\(\)\n    ref\.clearMediaItems\(\)\n    sources\.clear\(\)(?:\n    previousMediaItemIndex = 0)?/;
    const patchedClearBlock = `  fun clear() {
    isClearingMediaItems = true
    try {
      ref.pause()
      ref.clearMediaItems()
      sources.clear()
      previousMediaItemIndex = 0
      previousPlaybackState = Player.STATE_IDLE
    } finally {
      isClearingMediaItems = false
    }`;

    const originalOnPlayback = `  override fun onPlayerError(error: PlaybackException) {`;
    const patchedOnPlayback = `  override fun onPlaybackStateUpdated(playbackState: Int, justFinished: Boolean) {
    // Clearing media items can transition ExoPlayer to STATE_ENDED; never emit
    // didJustFinish for an empty or actively-clearing playlist.
    val actuallyFinished = justFinished && !isClearingMediaItems && trackCount > 0
    super.onPlaybackStateUpdated(playbackState, actuallyFinished)
  }

  override fun onPlayerError(error: PlaybackException) {`;

    if (
      !content.includes(originalField) ||
      !originalClearRegex.test(content) ||
      !content.includes(originalOnPlayback)
    ) {
      console.error('[patch-expo-audio] Unexpected AudioPlaylist.kt clear/state structure; patch not applied.');
      process.exit(1);
    }

    content = content
      .replace(originalField, patchedField)
      .replace(originalClearRegex, patchedClearBlock)
      .replace(originalOnPlayback, patchedOnPlayback);
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(targetPath, content, 'utf8');
    console.log('[patch-expo-audio] Successfully patched AudioPlaylist.kt.');
  } else {
    console.log('[patch-expo-audio] AudioPlaylist.kt already patched.');
  }
}

patchMetadataInjectingPlayer();
patchAudioPlaylist();
