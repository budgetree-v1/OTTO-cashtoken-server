export type CityCenter = {
  city: string;
  state: string;
  regionType: 'Metro' | 'Tier 1' | 'Tier 2/3';
  lat: number;
  lon: number;
};

export const INDIAN_CITY_CENTERS: CityCenter[] = [
  { city: 'Mumbai', state: 'Maharashtra', regionType: 'Metro', lat: 19.076, lon: 72.8777 },
  { city: 'Delhi', state: 'Delhi', regionType: 'Metro', lat: 28.6139, lon: 77.209 },
  { city: 'Bengaluru', state: 'Karnataka', regionType: 'Metro', lat: 12.9716, lon: 77.5946 },
  { city: 'Hyderabad', state: 'Telangana', regionType: 'Metro', lat: 17.385, lon: 78.4867 },
  { city: 'Chennai', state: 'Tamil Nadu', regionType: 'Metro', lat: 13.0827, lon: 80.2707 },
  { city: 'Pune', state: 'Maharashtra', regionType: 'Metro', lat: 18.5204, lon: 73.8567 },
  { city: 'Kolkata', state: 'West Bengal', regionType: 'Metro', lat: 22.5726, lon: 88.3639 },
  { city: 'Ahmedabad', state: 'Gujarat', regionType: 'Tier 1', lat: 23.0225, lon: 72.5714 },
  { city: 'Surat', state: 'Gujarat', regionType: 'Tier 1', lat: 21.1702, lon: 72.8311 },
  { city: 'Jaipur', state: 'Rajasthan', regionType: 'Tier 1', lat: 26.9124, lon: 75.7873 },
  { city: 'Lucknow', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 26.8467, lon: 80.9462 },
  { city: 'Kanpur', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 26.4499, lon: 80.3319 },
  { city: 'Nagpur', state: 'Maharashtra', regionType: 'Tier 1', lat: 21.1458, lon: 79.0882 },
  { city: 'Indore', state: 'Madhya Pradesh', regionType: 'Tier 1', lat: 22.7196, lon: 75.8577 },
  { city: 'Thane', state: 'Maharashtra', regionType: 'Tier 1', lat: 19.2183, lon: 72.9781 },
  { city: 'Bhopal', state: 'Madhya Pradesh', regionType: 'Tier 1', lat: 23.2599, lon: 77.4126 },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', regionType: 'Tier 1', lat: 17.6868, lon: 83.2185 },
  { city: 'Patna', state: 'Bihar', regionType: 'Tier 1', lat: 25.5941, lon: 85.1376 },
  { city: 'Vadodara', state: 'Gujarat', regionType: 'Tier 1', lat: 22.3072, lon: 73.1812 },
  { city: 'Ghaziabad', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 28.6692, lon: 77.4538 },
  { city: 'Ludhiana', state: 'Punjab', regionType: 'Tier 1', lat: 30.901, lon: 75.8573 },
  { city: 'Agra', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 27.1767, lon: 78.0081 },
  { city: 'Nashik', state: 'Maharashtra', regionType: 'Tier 1', lat: 19.9975, lon: 73.7898 },
  { city: 'Faridabad', state: 'Haryana', regionType: 'Tier 1', lat: 28.4089, lon: 77.3178 },
  { city: 'Meerut', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 28.9845, lon: 77.7064 },
  { city: 'Rajkot', state: 'Gujarat', regionType: 'Tier 1', lat: 22.3039, lon: 70.8022 },
  { city: 'Varanasi', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 25.3176, lon: 82.9739 },
  { city: 'Coimbatore', state: 'Tamil Nadu', regionType: 'Tier 1', lat: 11.0168, lon: 76.9558 },
  { city: 'Jabalpur', state: 'Madhya Pradesh', regionType: 'Tier 1', lat: 23.1815, lon: 79.9864 },
  { city: 'Gwalior', state: 'Madhya Pradesh', regionType: 'Tier 1', lat: 26.2183, lon: 78.1828 },
  { city: 'Vijayawada', state: 'Andhra Pradesh', regionType: 'Tier 1', lat: 16.5062, lon: 80.648 },
  { city: 'Jodhpur', state: 'Rajasthan', regionType: 'Tier 1', lat: 26.2389, lon: 73.0243 },
  { city: 'Madurai', state: 'Tamil Nadu', regionType: 'Tier 1', lat: 9.9252, lon: 78.1198 },
  { city: 'Raipur', state: 'Chhattisgarh', regionType: 'Tier 1', lat: 21.2514, lon: 81.6296 },
  { city: 'Kota', state: 'Rajasthan', regionType: 'Tier 1', lat: 25.2138, lon: 75.8648 },
  { city: 'Guwahati', state: 'Assam', regionType: 'Tier 1', lat: 26.1445, lon: 91.7362 },
  { city: 'Chandigarh', state: 'Chandigarh', regionType: 'Tier 1', lat: 30.7333, lon: 76.7794 },
  { city: 'Thiruvananthapuram', state: 'Kerala', regionType: 'Tier 1', lat: 8.5241, lon: 76.9366 },
  { city: 'Solapur', state: 'Maharashtra', regionType: 'Tier 1', lat: 17.6599, lon: 75.9064 },
  { city: 'Hubli', state: 'Karnataka', regionType: 'Tier 1', lat: 15.3647, lon: 75.124 },
  { city: 'Tiruchirappalli', state: 'Tamil Nadu', regionType: 'Tier 1', lat: 10.7905, lon: 78.7047 },
  { city: 'Mysore', state: 'Karnataka', regionType: 'Tier 1', lat: 12.2958, lon: 76.6394 },
  { city: 'Bareilly', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 28.367, lon: 79.4304 },
  { city: 'Moradabad', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 28.8389, lon: 78.7768 },
  { city: 'Aligarh', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.8974, lon: 78.088 },
  { city: 'Dehradun', state: 'Uttarakhand', regionType: 'Tier 2/3', lat: 30.3165, lon: 78.0322 },
  { city: 'Ranchi', state: 'Jharkhand', regionType: 'Tier 2/3', lat: 23.3441, lon: 85.3096 },
  { city: 'Bhubaneswar', state: 'Odisha', regionType: 'Tier 2/3', lat: 20.2961, lon: 85.8245 },
  { city: 'Amritsar', state: 'Punjab', regionType: 'Tier 2/3', lat: 31.634, lon: 74.8723 },
  { city: 'Udaipur', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 24.5854, lon: 73.7125 },
  { city: 'Noida', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 28.5355, lon: 77.391 },
  { city: 'Greater Noida', state: 'Uttar Pradesh', regionType: 'Tier 1', lat: 28.4744, lon: 77.504 },
  { city: 'Gurugram', state: 'Haryana', regionType: 'Tier 1', lat: 28.4595, lon: 77.0266 },
  { city: 'Navi Mumbai', state: 'Maharashtra', regionType: 'Tier 1', lat: 19.033, lon: 73.0297 },
  { city: 'Kochi', state: 'Kerala', regionType: 'Tier 1', lat: 9.9312, lon: 76.2673 },
  { city: 'Prayagraj', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 25.4358, lon: 81.8463 },
  { city: 'Gorakhpur', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 26.7606, lon: 83.3732 },
  { city: 'Saharanpur', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 29.968, lon: 77.551 },
  { city: 'Jhansi', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 25.4484, lon: 78.5685 },
  { city: 'Mathura', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.4924, lon: 77.6737 },
  { city: 'Shahjahanpur', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.8815, lon: 79.909 },
  { city: 'Pilibhit', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 28.6314, lon: 79.8045 },
  { city: 'Budaun', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 28.0362, lon: 79.1267 },
  { city: 'Rampur', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 28.8108, lon: 79.0258 },
  { city: 'Muzaffarnagar', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 29.4727, lon: 77.7085 },
  { city: 'Bulandshahr', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 28.407, lon: 77.8498 },
  { city: 'Etawah', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 26.7769, lon: 79.023 },
  { city: 'Farrukhabad', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.3906, lon: 79.58 },
  { city: 'Lakhimpur Kheri', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.9462, lon: 80.7787 },
  { city: 'Sitapur', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.568, lon: 80.679 },
  { city: 'Ayodhya', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 26.7922, lon: 82.1998 },
  { city: 'Bahraich', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 27.5743, lon: 81.5942 },
  { city: 'Azamgarh', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 26.0739, lon: 83.1859 },
  { city: 'Mirzapur', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 25.1337, lon: 82.5644 },
  { city: 'Banda', state: 'Uttar Pradesh', regionType: 'Tier 2/3', lat: 25.4763, lon: 80.3395 },
  { city: 'Haldwani', state: 'Uttarakhand', regionType: 'Tier 2/3', lat: 29.2183, lon: 79.513 },
  { city: 'Haridwar', state: 'Uttarakhand', regionType: 'Tier 2/3', lat: 29.9457, lon: 78.1642 },
  { city: 'Pithoragarh', state: 'Uttarakhand', regionType: 'Tier 2/3', lat: 29.5829, lon: 80.2182 },
  { city: 'Uttarkashi', state: 'Uttarakhand', regionType: 'Tier 2/3', lat: 30.7268, lon: 78.4354 },
  { city: 'Joshimath', state: 'Uttarakhand', regionType: 'Tier 2/3', lat: 30.555, lon: 79.5642 },
  { city: 'Shimla', state: 'Himachal Pradesh', regionType: 'Tier 2/3', lat: 31.1048, lon: 77.1734 },
  { city: 'Dharamshala', state: 'Himachal Pradesh', regionType: 'Tier 2/3', lat: 32.219, lon: 76.3234 },
  { city: 'Manali', state: 'Himachal Pradesh', regionType: 'Tier 2/3', lat: 32.2432, lon: 77.1892 },
  { city: 'Kaza', state: 'Himachal Pradesh', regionType: 'Tier 2/3', lat: 32.2276, lon: 78.071 },
  { city: 'Srinagar', state: 'Jammu and Kashmir', regionType: 'Tier 2/3', lat: 34.0837, lon: 74.7973 },
  { city: 'Jammu', state: 'Jammu and Kashmir', regionType: 'Tier 2/3', lat: 32.7266, lon: 74.857 },
  { city: 'Leh', state: 'Ladakh', regionType: 'Tier 2/3', lat: 34.1526, lon: 77.5771 },
  { city: 'Kargil', state: 'Ladakh', regionType: 'Tier 2/3', lat: 34.5539, lon: 76.1349 },
  { city: 'Jalandhar', state: 'Punjab', regionType: 'Tier 2/3', lat: 31.326, lon: 75.5762 },
  { city: 'Patiala', state: 'Punjab', regionType: 'Tier 2/3', lat: 30.3398, lon: 76.3869 },
  { city: 'Bathinda', state: 'Punjab', regionType: 'Tier 2/3', lat: 30.211, lon: 74.9455 },
  { city: 'Pathankot', state: 'Punjab', regionType: 'Tier 2/3', lat: 32.2733, lon: 75.6522 },
  { city: 'Ferozepur', state: 'Punjab', regionType: 'Tier 2/3', lat: 30.9331, lon: 74.6225 },
  { city: 'Panipat', state: 'Haryana', regionType: 'Tier 2/3', lat: 29.3909, lon: 76.9635 },
  { city: 'Rohtak', state: 'Haryana', regionType: 'Tier 2/3', lat: 28.8955, lon: 76.6066 },
  { city: 'Hisar', state: 'Haryana', regionType: 'Tier 2/3', lat: 29.1492, lon: 75.7217 },
  { city: 'Karnal', state: 'Haryana', regionType: 'Tier 2/3', lat: 29.6857, lon: 76.9905 },
  { city: 'Ambala', state: 'Haryana', regionType: 'Tier 2/3', lat: 30.3782, lon: 76.7767 },
  { city: 'Rewari', state: 'Haryana', regionType: 'Tier 2/3', lat: 28.1928, lon: 76.6239 },
  { city: 'Alwar', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 27.553, lon: 76.6346 },
  { city: 'Bharatpur', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 27.2152, lon: 77.503 },
  { city: 'Ajmer', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 26.4499, lon: 74.6399 },
  { city: 'Bikaner', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 28.0229, lon: 73.3119 },
  { city: 'Sri Ganganagar', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 29.9038, lon: 73.8772 },
  { city: 'Sikar', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 27.6094, lon: 75.1399 },
  { city: 'Bhilwara', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 25.3407, lon: 74.6313 },
  { city: 'Pali', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 25.7711, lon: 73.3234 },
  { city: 'Barmer', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 25.7521, lon: 71.3967 },
  { city: 'Jaisalmer', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 26.9157, lon: 70.9083 },
  { city: 'Banswara', state: 'Rajasthan', regionType: 'Tier 2/3', lat: 23.5461, lon: 74.435 },
  { city: 'Bhavnagar', state: 'Gujarat', regionType: 'Tier 2/3', lat: 21.7645, lon: 72.1519 },
  { city: 'Jamnagar', state: 'Gujarat', regionType: 'Tier 2/3', lat: 22.4707, lon: 70.0577 },
  { city: 'Junagadh', state: 'Gujarat', regionType: 'Tier 2/3', lat: 21.5222, lon: 70.4579 },
  { city: 'Bhuj', state: 'Gujarat', regionType: 'Tier 2/3', lat: 23.242, lon: 69.6669 },
  { city: 'Palanpur', state: 'Gujarat', regionType: 'Tier 2/3', lat: 24.1725, lon: 72.4381 },
  { city: 'Vapi', state: 'Gujarat', regionType: 'Tier 2/3', lat: 20.3893, lon: 72.9106 },
  { city: 'Dahod', state: 'Gujarat', regionType: 'Tier 2/3', lat: 22.8345, lon: 74.2551 },
  { city: 'Ujjain', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 23.1765, lon: 75.7885 },
  { city: 'Ratlam', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 23.3315, lon: 75.0367 },
  { city: 'Khandwa', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 21.8314, lon: 76.3498 },
  { city: 'Sagar', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 23.8388, lon: 78.7378 },
  { city: 'Satna', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 24.6005, lon: 80.8322 },
  { city: 'Rewa', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 24.5373, lon: 81.3042 },
  { city: 'Shahdol', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 23.3017, lon: 81.3569 },
  { city: 'Singrauli', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 24.1997, lon: 82.6753 },
  { city: 'Chhindwara', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 22.0574, lon: 78.9382 },
  { city: 'Betul', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 21.9014, lon: 77.8968 },
  { city: 'Guna', state: 'Madhya Pradesh', regionType: 'Tier 2/3', lat: 24.6469, lon: 77.3113 },
  { city: 'Bilaspur', state: 'Chhattisgarh', regionType: 'Tier 2/3', lat: 22.0797, lon: 82.1409 },
  { city: 'Korba', state: 'Chhattisgarh', regionType: 'Tier 2/3', lat: 22.3595, lon: 82.7501 },
  { city: 'Ambikapur', state: 'Chhattisgarh', regionType: 'Tier 2/3', lat: 23.1186, lon: 83.1979 },
  { city: 'Jagdalpur', state: 'Chhattisgarh', regionType: 'Tier 2/3', lat: 19.0748, lon: 82.008 },
  { city: 'Aurangabad', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 19.8762, lon: 75.3433 },
  { city: 'Kolhapur', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 16.705, lon: 74.2433 },
  { city: 'Amravati', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 20.9374, lon: 77.7796 },
  { city: 'Akola', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 20.7002, lon: 77.0082 },
  { city: 'Nanded', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 19.1383, lon: 77.321 },
  { city: 'Latur', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 18.4088, lon: 76.5604 },
  { city: 'Jalgaon', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 21.0077, lon: 75.5626 },
  { city: 'Dhule', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 20.9042, lon: 74.7749 },
  { city: 'Ahmednagar', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 19.0948, lon: 74.748 },
  { city: 'Chandrapur', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 19.9615, lon: 79.2961 },
  { city: 'Ratnagiri', state: 'Maharashtra', regionType: 'Tier 2/3', lat: 16.9902, lon: 73.312 },
  { city: 'Panaji', state: 'Goa', regionType: 'Tier 2/3', lat: 15.4909, lon: 73.8278 },
  { city: 'Belagavi', state: 'Karnataka', regionType: 'Tier 2/3', lat: 15.8497, lon: 74.4977 },
  { city: 'Mangaluru', state: 'Karnataka', regionType: 'Tier 2/3', lat: 12.9141, lon: 74.856 },
  { city: 'Kalaburagi', state: 'Karnataka', regionType: 'Tier 2/3', lat: 17.3297, lon: 76.8343 },
  { city: 'Vijayapura', state: 'Karnataka', regionType: 'Tier 2/3', lat: 16.8302, lon: 75.71 },
  { city: 'Ballari', state: 'Karnataka', regionType: 'Tier 2/3', lat: 15.1394, lon: 76.9214 },
  { city: 'Davanagere', state: 'Karnataka', regionType: 'Tier 2/3', lat: 14.4644, lon: 75.9218 },
  { city: 'Shivamogga', state: 'Karnataka', regionType: 'Tier 2/3', lat: 13.9299, lon: 75.5681 },
  { city: 'Raichur', state: 'Karnataka', regionType: 'Tier 2/3', lat: 16.2076, lon: 77.3463 },
  { city: 'Kozhikode', state: 'Kerala', regionType: 'Tier 2/3', lat: 11.2588, lon: 75.7804 },
  { city: 'Kannur', state: 'Kerala', regionType: 'Tier 2/3', lat: 11.8745, lon: 75.3704 },
  { city: 'Thrissur', state: 'Kerala', regionType: 'Tier 2/3', lat: 10.5276, lon: 76.2144 },
  { city: 'Kollam', state: 'Kerala', regionType: 'Tier 2/3', lat: 8.8932, lon: 76.6141 },
  { city: 'Salem', state: 'Tamil Nadu', regionType: 'Tier 2/3', lat: 11.6643, lon: 78.146 },
  { city: 'Tirunelveli', state: 'Tamil Nadu', regionType: 'Tier 2/3', lat: 8.7139, lon: 77.7567 },
  { city: 'Vellore', state: 'Tamil Nadu', regionType: 'Tier 2/3', lat: 12.9165, lon: 79.1325 },
  { city: 'Thanjavur', state: 'Tamil Nadu', regionType: 'Tier 2/3', lat: 10.787, lon: 79.1378 },
  { city: 'Ramanathapuram', state: 'Tamil Nadu', regionType: 'Tier 2/3', lat: 9.3639, lon: 78.8395 },
  { city: 'Puducherry', state: 'Puducherry', regionType: 'Tier 2/3', lat: 11.9416, lon: 79.8083 },
  { city: 'Tirupati', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 13.6288, lon: 79.4192 },
  { city: 'Nellore', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 14.4426, lon: 79.9865 },
  { city: 'Guntur', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 16.3067, lon: 80.4365 },
  { city: 'Kurnool', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 15.8281, lon: 78.0373 },
  { city: 'Anantapur', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 14.6819, lon: 77.6006 },
  { city: 'Kadapa', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 14.4673, lon: 78.8242 },
  { city: 'Ongole', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 15.5057, lon: 80.0499 },
  { city: 'Rajahmundry', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 17.0005, lon: 81.804 },
  { city: 'Srikakulam', state: 'Andhra Pradesh', regionType: 'Tier 2/3', lat: 18.2949, lon: 83.8938 },
  { city: 'Warangal', state: 'Telangana', regionType: 'Tier 2/3', lat: 17.9689, lon: 79.5941 },
  { city: 'Nizamabad', state: 'Telangana', regionType: 'Tier 2/3', lat: 18.6725, lon: 78.0941 },
  { city: 'Karimnagar', state: 'Telangana', regionType: 'Tier 2/3', lat: 18.4386, lon: 79.1288 },
  { city: 'Khammam', state: 'Telangana', regionType: 'Tier 2/3', lat: 17.2473, lon: 80.1514 },
  { city: 'Adilabad', state: 'Telangana', regionType: 'Tier 2/3', lat: 19.6641, lon: 78.532 },
  { city: 'Cuttack', state: 'Odisha', regionType: 'Tier 2/3', lat: 20.4625, lon: 85.883 },
  { city: 'Rourkela', state: 'Odisha', regionType: 'Tier 2/3', lat: 22.2604, lon: 84.8536 },
  { city: 'Sambalpur', state: 'Odisha', regionType: 'Tier 2/3', lat: 21.4669, lon: 83.9812 },
  { city: 'Berhampur', state: 'Odisha', regionType: 'Tier 2/3', lat: 19.315, lon: 84.7941 },
  { city: 'Balasore', state: 'Odisha', regionType: 'Tier 2/3', lat: 21.4934, lon: 86.9135 },
  { city: 'Bhawanipatna', state: 'Odisha', regionType: 'Tier 2/3', lat: 19.9074, lon: 83.1642 },
  { city: 'Jeypore', state: 'Odisha', regionType: 'Tier 2/3', lat: 18.856, lon: 82.5716 },
  { city: 'Jamshedpur', state: 'Jharkhand', regionType: 'Tier 2/3', lat: 22.8046, lon: 86.2029 },
  { city: 'Dhanbad', state: 'Jharkhand', regionType: 'Tier 2/3', lat: 23.7957, lon: 86.4304 },
  { city: 'Deoghar', state: 'Jharkhand', regionType: 'Tier 2/3', lat: 24.4826, lon: 86.6997 },
  { city: 'Daltonganj', state: 'Jharkhand', regionType: 'Tier 2/3', lat: 24.0397, lon: 84.0658 },
  { city: 'Gaya', state: 'Bihar', regionType: 'Tier 2/3', lat: 24.7914, lon: 85.0002 },
  { city: 'Muzaffarpur', state: 'Bihar', regionType: 'Tier 2/3', lat: 26.1209, lon: 85.3647 },
  { city: 'Bhagalpur', state: 'Bihar', regionType: 'Tier 2/3', lat: 25.2425, lon: 86.9842 },
  { city: 'Darbhanga', state: 'Bihar', regionType: 'Tier 2/3', lat: 26.1542, lon: 85.8918 },
  { city: 'Purnia', state: 'Bihar', regionType: 'Tier 2/3', lat: 25.7771, lon: 87.4753 },
  { city: 'Bettiah', state: 'Bihar', regionType: 'Tier 2/3', lat: 26.8028, lon: 84.5028 },
  { city: 'Siliguri', state: 'West Bengal', regionType: 'Tier 2/3', lat: 26.7271, lon: 88.3953 },
  { city: 'Asansol', state: 'West Bengal', regionType: 'Tier 2/3', lat: 23.6739, lon: 86.9524 },
  { city: 'Durgapur', state: 'West Bengal', regionType: 'Tier 2/3', lat: 23.5204, lon: 87.3119 },
  { city: 'Malda', state: 'West Bengal', regionType: 'Tier 2/3', lat: 25.0108, lon: 88.1411 },
  { city: 'Kharagpur', state: 'West Bengal', regionType: 'Tier 2/3', lat: 22.346, lon: 87.232 },
  { city: 'Berhampore', state: 'West Bengal', regionType: 'Tier 2/3', lat: 24.1005, lon: 88.2509 },
  { city: 'Cooch Behar', state: 'West Bengal', regionType: 'Tier 2/3', lat: 26.3239, lon: 89.451 },
  { city: 'Gangtok', state: 'Sikkim', regionType: 'Tier 2/3', lat: 27.3389, lon: 88.6065 },
  { city: 'Dibrugarh', state: 'Assam', regionType: 'Tier 2/3', lat: 27.4728, lon: 94.912 },
  { city: 'Jorhat', state: 'Assam', regionType: 'Tier 2/3', lat: 26.7509, lon: 94.2037 },
  { city: 'Tezpur', state: 'Assam', regionType: 'Tier 2/3', lat: 26.6528, lon: 92.7926 },
  { city: 'Silchar', state: 'Assam', regionType: 'Tier 2/3', lat: 24.8333, lon: 92.7789 },
  { city: 'Shillong', state: 'Meghalaya', regionType: 'Tier 2/3', lat: 25.5788, lon: 91.8933 },
  { city: 'Tura', state: 'Meghalaya', regionType: 'Tier 2/3', lat: 25.5142, lon: 90.2032 },
  { city: 'Agartala', state: 'Tripura', regionType: 'Tier 2/3', lat: 23.8315, lon: 91.2868 },
  { city: 'Aizawl', state: 'Mizoram', regionType: 'Tier 2/3', lat: 23.7271, lon: 92.7176 },
  { city: 'Lunglei', state: 'Mizoram', regionType: 'Tier 2/3', lat: 22.8671, lon: 92.7655 },
  { city: 'Imphal', state: 'Manipur', regionType: 'Tier 2/3', lat: 24.817, lon: 93.9368 },
  { city: 'Kohima', state: 'Nagaland', regionType: 'Tier 2/3', lat: 25.6751, lon: 94.1086 },
  { city: 'Itanagar', state: 'Arunachal Pradesh', regionType: 'Tier 2/3', lat: 27.0844, lon: 93.6053 },
  { city: 'Tawang', state: 'Arunachal Pradesh', regionType: 'Tier 2/3', lat: 27.5861, lon: 91.8594 },
  { city: 'Pasighat', state: 'Arunachal Pradesh', regionType: 'Tier 2/3', lat: 28.0632, lon: 95.3269 },
  { city: 'Tezu', state: 'Arunachal Pradesh', regionType: 'Tier 2/3', lat: 27.9247, lon: 96.1648 },
  { city: 'Port Blair', state: 'Andaman and Nicobar Islands', regionType: 'Tier 2/3', lat: 11.6234, lon: 92.7265 },
];

export const FOCUS_CITIES = [
  'Mumbai',
  'Delhi',
  'Bengaluru',
  'Hyderabad',
  'Chennai',
  'Pune',
];

/**
 * Shown wherever a city can't be named: no usable coordinates, or more than
 * 120 km from every listed city. Not a city: never count it as one.
 */
export const UNKNOWN_LOCATION = 'Unknown Location';

/** Coordinates outside this box are not a usable location. */
export const INDIA = { minLat: 8, maxLat: 37, minLon: 68, maxLon: 97 };

const EARTH_RADIUS_KM = 6371;
const DEFAULT_MAX_CITY_DISTANCE_KM = 120;

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** The nearest listed city, or null when there is none within the distance. */
export function resolveNearestCity(
  lat: number,
  lon: number,
  maxDistanceKm = DEFAULT_MAX_CITY_DISTANCE_KM,
): CityCenter | null {
  let nearest: CityCenter | null = null;
  let minDistance = maxDistanceKm;

  for (const cityCenter of INDIAN_CITY_CENTERS) {
    const distance = haversineDistanceKm(lat, lon, cityCenter.lat, cityCenter.lon);
    if (distance <= minDistance) {
      minDistance = distance;
      nearest = cityCenter;
    }
  }
  return nearest;
}

/** Whether stored coordinates are a usable place in India. */
export function hasLocation(lattitude: unknown, longitude: unknown): boolean {
  const lat = parseFloat(String(lattitude));
  const lon = parseFloat(String(longitude));
  return (
    lat >= INDIA.minLat &&
    lat <= INDIA.maxLat &&
    lon >= INDIA.minLon &&
    lon <= INDIA.maxLon
  );
}

/** City name for stored coordinates, or "Unknown Location". */
export function cityOf(lattitude: unknown, longitude: unknown): string {
  if (!hasLocation(lattitude, longitude)) return UNKNOWN_LOCATION;
  const nearest = resolveNearestCity(
    parseFloat(String(lattitude)),
    parseFloat(String(longitude)),
  );
  return nearest?.city ?? UNKNOWN_LOCATION;
}

/** City names for a filter: in order, with the unknown ones last. */
export function cityOptions(cities: string[]): string[] {
  const named = new Set(cities);
  const unknown = named.delete(UNKNOWN_LOCATION);
  return [...[...named].sort(), ...(unknown ? [UNKNOWN_LOCATION] : [])];
}

/** State and region of a city from cityOf(), or null when it is unknown. */
export function placeOf(city: string) {
  const center = INDIAN_CITY_CENTERS.find((row) => row.city === city);
  return center ? { state: center.state, region: center.regionType } : null;
}

/** Where to draw a city on a map. Not where anyone scanned. */
export function centerOf(city: string) {
  const { lat, lon } =
    INDIAN_CITY_CENTERS.find((row) => row.city === city) ?? {};
  return { lat, lon };
}

type Cluster = { lat: number; lon: number; scans: number };

function countBy(clusters: Cluster[], key: (city: CityCenter | null) => string) {
  const counts = new Map<string, number>();
  for (const { lat, lon, scans } of clusters) {
    const name = key(resolveNearestCity(lat, lon));
    counts.set(name, (counts.get(name) || 0) + scans);
  }
  return counts;
}

export const aggregateScansByCity = (clusters: Cluster[]) =>
  [...countBy(clusters, (city) => city?.city ?? UNKNOWN_LOCATION)]
    .map(([city, scans]) => ({ city, scans }))
    .sort((a, b) => b.scans - a.scans);

/** Scans per region. Unknown places belong to none and are listed apart. */
export const aggregateScansByRegion = (clusters: Cluster[]) =>
  countBy(clusters, (city) => city?.regionType ?? UNKNOWN_LOCATION);

/** To a whole number for display: 7.5 becomes 7, and 7.6 becomes 8. */
export const roundHalfDown = (value: number) =>
  Math.ceil(value - 0.5) || 0; // never -0

/**
 * City figures that share one scope: `cities` holds every named city, so
 * totalCities, the average and any top-N list can't disagree.
 */
export function summarizeCities(clusters: Cluster[]) {
  const rows = aggregateScansByCity(clusters);
  const cities = rows
    .filter((row) => row.city !== UNKNOWN_LOCATION)
    .map((row) => ({ ...row, ...centerOf(row.city) }));
  const cityScans = cities.reduce((sum, row) => sum + row.scans, 0);
  const totalScans = rows.reduce((sum, row) => sum + row.scans, 0);
  const average = cities.length > 0 ? cityScans / cities.length : 0;

  return {
    allCities: rows,
    cities,
    totalScans,
    totalCities: cities.length,
    /** Scans with coordinates that are not near any listed city */
    unknownLocationScans: totalScans - cityScans,
    avgScansPerCity: roundHalfDown(average),
    /** Not rounded, for calculations */
    avgScansPerCityExact: average,
  };
}
