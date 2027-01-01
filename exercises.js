/* Calories burned = MET x weight (kg) x minutes / 60. MET = how many times harder than sitting still.
   Values are from the 2024 Adult Compendium of Physical Activities (pacompendium.com), checked on 2026-12-29, normal (not competitive) effort.
   Each row: names (the first is shown, the rest also match), MET, and 1 where the Compendium has no entry and the closest one is used. */
window.EXERCISES = [
  // sports
  ['Cricket', 4.8], ['Badminton|shuttle', 5.5], ['Badminton match', 7], ['Football|soccer|futsal', 7], ['Football match|soccer match', 9.5],
  ['Basketball', 7.5], ['Shooting baskets', 5], ['Volleyball', 4], ['Beach volleyball', 8], ['Throwball', 4, 1], ['Netball', 7],
  ['Table tennis|ping pong|tt', 4], ['Tennis', 6.8], ['Tennis doubles', 4.5], ['Squash', 7.3], ['Racquetball', 7], ['Padel', 6, 1], ['Pickleball', 4.5, 1],
  ['Hockey', 7.8], ['Handball', 8], ['Rugby', 8.3], ['Touch rugby', 6.3], ['Baseball|softball', 5], ['Golf', 4.5], ['Frisbee', 3], ['Ultimate frisbee', 8],
  ['Kabaddi|kabadi|kabbadi', 6.3, 1], ['Kho kho|khokho|kho-kho', 5.8, 1], ['Tag|pakdam pakdai|chain chain', 5.8, 1], ['Hopscotch|dodgeball|children\'s games', 5.8],
  ['Bowling', 3.8], ['Billiards|pool|snooker', 2.5], ['Archery', 4.3], ['Darts', 2.5], ['Fencing', 6], ['Gymnastics', 3.8], ['Trampoline', 6.3],
  ['Skating|roller skating', 7], ['Rollerblading|inline skating', 7.5], ['Skateboarding', 5], ['Horse riding', 5.5], ['Rock climbing|wall climbing|climbing', 5.8], ['Bouldering', 8.8],
  ['Boxing', 7.8], ['Punching bag|bag work', 5.8], ['Kickboxing', 7.3], ['Karate|taekwondo|martial arts|muay thai|mma', 10.3], ['Judo', 11.3], ['Kung fu', 5.5],
  ['Kalaripayattu|kalari|silambam', 5.3, 1], ['Wrestling|kushti', 6], ['Tai chi', 3.3],
  // walking, running, cycling, water
  ['Walking|walk|stroll', 3.8], ['Brisk walk|power walk|fast walk', 4.8], ['Dog walk|walking the dog', 3], ['Jogging|jog', 7.5], ['Running|run', 9.3],
  ['Treadmill|treadmill walk', 4.8], ['Treadmill run|treadmill jog', 8.3], ['Climbing stairs|stairs|stair climbing|steps', 6.8], ['Hiking|hike', 6], ['Trekking|trek', 7.8],
  ['Cycling|cycle|bike|biking|bicycle', 7], ['Slow cycling|easy cycling', 4.3], ['Spinning|spin class', 9], ['Exercise bike|stationary bike|gym cycle', 6.8],
  ['Swimming|swim', 6], ['Swimming laps|swim laps', 8], ['Water aerobics', 5.5], ['Kayaking', 5], ['Surfing', 3], ['Rowing machine|rowing', 5],
  // gym and home workouts
  ['Gym|workout', 5], ['Weight training|weights|strength training|strength|lifting|dumbbells', 3.5], ['Heavy weights|heavy lifting|bodybuilding|powerlifting', 6],
  ['HIIT|interval training|tabata', 7], ['CrossFit|circuit training|circuit|bootcamp', 5], ['Bodyweight workout|calisthenics|push-ups|pushups|pull-ups|pullups|sit-ups|situps|squats', 3.8],
  ['Core workout|crunches|plank|abs', 2.8], ['Kettlebell', 9.8], ['Skipping|jump rope|rope', 11], ['Elliptical|cross trainer', 5], ['Stair climber|stair machine|stepmill', 9.3],
  ['Aerobics', 7.3], ['Step aerobics', 7.3], ['Zumba', 6.5], ['Hula hoop|hooping', 5.8], ['Stretching|stretch', 2.3], ['Pilates', 2.8],
  ['Yoga', 2.3], ['Power yoga', 4], ['Hot yoga', 3], ['Surya namaskar|sun salutation', 3.5], ['Pranayama|breathing exercise', 2],
  // dance
  ['Dancing|dance|bollywood', 5, 1], ['Garba|dandiya|raas', 5, 1], ['Bhangra|gidda', 5, 1], ['Bharatanatyam|kathak|kuchipudi|odissi|mohiniyattam|classical dance', 5, 1],
  ['Folk dance', 5], ['Salsa', 4.8], ['Ballet', 5], ['Contemporary dance', 3.8],
  // around the house
  ['Housework|cleaning|household chores', 3.3], ['Sweeping|jhadu', 3.3], ['Mopping|pocha', 3.5], ['Washing clothes by hand', 2.3], ['Washing the car|car wash', 3.5],
  ['Gardening', 3.8], ['Digging', 5], ['Playing with kids|playing with children', 3.5],
];
