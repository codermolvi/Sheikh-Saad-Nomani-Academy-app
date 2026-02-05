import React, { useState } from 'react';
import {
  Box,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  OutlinedInput,
  Typography,
  useTheme,
} from '@mui/material';
import {
  Language as LanguageIcon,
} from '@mui/icons-material';

const LANGUAGES = [
  { code: 'en', label: 'English', color: '#1976d2' },
  { code: 'hi', label: 'Hindi', color: '#f50057' },
  { code: 'ur', label: 'Urdu', color: '#00acc1' },
  { code: 'ro-ur', label: 'Roman Urdu/Hindi', color: '#ff9800' },
  { code: 'unknown', label: 'Unknown', color: '#757575' },
];

function LanguageFilter({ selectedLanguages, onLanguageChange, showCounts, languageCounts }) {
  const theme = useTheme();

  const handleChange = (event) => {
    const value = event.target.value;
    onLanguageChange(typeof value === 'string' ? value.split(',') : value);
  };

  const getLanguageLabel = (code) => {
    const lang = LANGUAGES.find(l => l.code === code);
    if (!lang) return code;
    
    if (showCounts && languageCounts && languageCounts[lang.label]) {
      return `${lang.label} (${languageCounts[lang.label]})`;
    }
    
    return lang.label;
  };

  const getLanguageColor = (code) => {
    const lang = LANGUAGES.find(l => l.code === code);
    return lang?.color || theme.palette.grey[500];
  };

  return (
    <FormControl size="small" sx={{ minWidth: 200 }}>
      <InputLabel>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <LanguageIcon fontSize="small" />
          Languages
        </Box>
      </InputLabel>
      <Select
        multiple
        value={selectedLanguages}
        onChange={handleChange}
        input={<OutlinedInput label="Languages" />}
        renderValue={(selected) => (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {selected.map((value) => (
              <Chip
                key={value}
                label={getLanguageLabel(value)}
                size="small"
                sx={{
                  height: 20,
                  backgroundColor: getLanguageColor(value),
                  color: 'white',
                  '& .MuiChip-label': {
                    px: 1,
                  },
                }}
              />
            ))}
          </Box>
        )}
      >
        {LANGUAGES.map((language) => (
          <MenuItem key={language.code} value={language.code}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
              <Box
                sx={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  backgroundColor: language.color,
                }}
              />
              <Typography variant="body2" sx={{ flex: 1 }}>
                {language.label}
              </Typography>
              {showCounts && languageCounts && languageCounts[language.label] && (
                <Typography variant="caption" color="text.secondary">
                  {languageCounts[language.label]}
                </Typography>
              )}
            </Box>
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

export default LanguageFilter;