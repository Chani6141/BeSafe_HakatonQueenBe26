import { config } from './config';
import app from './app';

app.listen(config.PORT, () => {
    console.log(`Be Safe server is running on port ${config.PORT}`);
});