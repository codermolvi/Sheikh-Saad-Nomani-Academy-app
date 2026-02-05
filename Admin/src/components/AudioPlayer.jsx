import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  IconButton,
  Slider,
  Typography,
  Paper,
  Chip,
  useTheme,
  alpha,
} from '@mui/material';
import {
  PlayArrow as PlayIcon,
  Pause as PauseIcon,
  VolumeUp as VolumeIcon,
  VolumeOff as MutedIcon,
  Download as DownloadIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';

function AudioPlayer({ audioUrl, transcript, language, severity, chunkIndex, callId }) {
  const theme = useTheme();
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(audio.duration);
    const handleEnded = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('loadedmetadata', updateDuration);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  const togglePlayPause = () => {
    if (!audioRef.current) return;
    
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleSeek = (event, newValue) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = newValue;
    setCurrentTime(newValue);
  };

  const handleVolumeChange = (event, newValue) => {
    if (!audioRef.current) return;
    audioRef.current.volume = newValue;
    setVolume(newValue);
    setIsMuted(newValue === 0);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    
    if (isMuted) {
      audioRef.current.volume = volume || 0.5;
      setIsMuted(false);
    } else {
      audioRef.current.volume = 0;
      setIsMuted(true);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const downloadAudio = () => {
    const link = document.createElement('a');
    link.href = audioUrl;
    link.download = `call_${callId}_chunk_${chunkIndex}.webm`;
    link.click();
  };

  const getSeverityColor = () => {
    switch(severity) {
      case 'high': return theme.palette.error.main;
      case 'medium': return theme.palette.warning.main;
      case 'low': return theme.palette.info.main;
      default: return theme.palette.text.secondary;
    }
  };

  return (
    <Paper
      sx={{
        p: 2,
        backgroundColor: severity === 'high' 
          ? alpha(theme.palette.error.main, 0.05)
          : 'background.paper',
        border: severity === 'high' 
          ? `1px solid ${alpha(theme.palette.error.main, 0.3)}`
          : 'none',
      }}
    >
      <audio ref={audioRef} src={audioUrl} />
      
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, gap: 1 }}>
        <Typography variant="subtitle2">
          Chunk #{chunkIndex}
        </Typography>
        <Chip
          label={language}
          size="small"
          color="primary"
          variant="outlined"
        />
        {severity && (
          <Chip
            icon={<WarningIcon />}
            label={severity}
            size="small"
            sx={{ 
              backgroundColor: alpha(getSeverityColor(), 0.1),
              color: getSeverityColor(),
              borderColor: getSeverityColor(),
            }}
          />
        )}
      </Box>

      {/* Player Controls */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <IconButton onClick={togglePlayPause} color="primary">
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </IconButton>
        
        <Typography variant="caption" sx={{ minWidth: 45 }}>
          {formatTime(currentTime)}
        </Typography>
        
        <Slider
          value={currentTime}
          max={duration || 100}
          onChange={handleSeek}
          sx={{ flex: 1, mx: 1 }}
          size="small"
        />
        
        <Typography variant="caption" sx={{ minWidth: 45 }}>
          {formatTime(duration)}
        </Typography>
        
        <IconButton onClick={toggleMute} size="small">
          {isMuted ? <MutedIcon /> : <VolumeIcon />}
        </IconButton>
        
        <Slider
          value={isMuted ? 0 : volume}
          max={1}
          step={0.1}
          onChange={handleVolumeChange}
          sx={{ width: 80 }}
          size="small"
        />
        
        <IconButton onClick={downloadAudio} size="small">
          <DownloadIcon />
        </IconButton>
      </Box>

      {/* Transcript */}
      {transcript && (
        <Box
          sx={{
            p: 1.5,
            backgroundColor: alpha(theme.palette.primary.main, 0.05),
            borderRadius: 1,
            borderLeft: `3px solid ${getSeverityColor()}`,
          }}
        >
          <Typography variant="caption" color="text.secondary" gutterBottom>
            Transcript:
          </Typography>
          <Typography variant="body2">
            {transcript}
          </Typography>
        </Box>
      )}
    </Paper>
  );
}

export default AudioPlayer;