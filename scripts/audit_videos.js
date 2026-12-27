
import { LOCAL_EXERCISES } from '../src/utils/localExercises.js';

function audit() {
    console.log(`Total Exercises: ${LOCAL_EXERCISES.length}`);

    const missingVideo = LOCAL_EXERCISES.filter(ex => !ex.video);

    console.log(`Missing Videos: ${missingVideo.length}`);

    if (missingVideo.length > 0) {
        console.log("\nExercises without videos:");
        missingVideo.forEach(ex => console.log(`- ${ex.name}`));
    }
}

audit();
